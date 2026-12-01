import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { calculated, fmtNumber, type FieldSource } from '../../../shared/domain/value-source.js';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { PROJECT_SOURCE_READER, type ProjectSourceReader } from '../../project-page/application/ports.js';
import { ProjectPageQueries } from '../../project-page/application/project-page.queries.js';
import {
  CLIENT_MODEL_KINDS, KIND_LABEL, MAPPING_SYSTEM, buildFacts, mappingPrompt, unfilledRows, validateSuggestions, type ClientModelKind, type FactSet,
} from '../domain/client-model.js';
import type { FilledField } from '../domain/field-map.js';
import {
  ASSEMBLY_SOURCE_READER, CLIENT_MODEL_REPOSITORY, CLIENT_WORKBOOK_FILES, COST_FACT_READER, SUGGEST_PRICE_MAPPING_TASK,
  type AssemblySourceReader, type ClientModelRepository, type ClientWorkbookFiles, type CostFactReader, type ModelDocument,
} from './ports.js';

const SUGGESTIONS = z.object({
  suggestions: z.array(z.object({ sheet: z.string(), cell: z.string(), fact: z.string(), reason: z.string() })),
});

export const suggestTaskKey = (modelId: string) => `${SUGGEST_PRICE_MAPPING_TASK}:${modelId}`;

/** Pendentes listadas por modelo; o resto vira uma contagem. */
const MAX_LEFTOVERS = 30;

/**
 * Planilha de preços e cronograma no modelo do cliente: escolha do modelo, sugestões do modelo de linguagem (fato da
 * planilha de custo → célula vazia do modelo), decisão do orçamentista e cópia preenchida só com o que foi confirmado.
 */
@Injectable()
export class ClientModels {
  constructor(
    private readonly page: ProjectPageQueries,
    @Inject(PROJECT_SOURCE_READER) private readonly projectSources: ProjectSourceReader,
    @Inject(ASSEMBLY_SOURCE_READER) private readonly sources: AssemblySourceReader,
    @Inject(CLIENT_MODEL_REPOSITORY) private readonly repo: ClientModelRepository,
    @Inject(CLIENT_WORKBOOK_FILES) private readonly files: ClientWorkbookFiles,
    @Inject(COST_FACT_READER) private readonly facts: CostFactReader,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  /** Planilhas do cliente (candidatas primeiro), modelos escolhidos e as sugestões de cada um. */
  async view(opportunityId: string, scope: string) {
    const [documents, models] = await Promise.all([this.repo.documents(opportunityId, scope), this.repo.list(opportunityId, scope)]);
    const withSuggestions = await Promise.all(models.map(async (m) => ({ ...m, suggestions: await this.repo.suggestions(m.id) })));
    return {
      documents: [...documents].sort((a, b) => Number(!a.kind) - Number(!b.kind) || a.path.localeCompare(b.path)),
      models: CLIENT_MODEL_KINDS.map((kind) => ({ kind, label: KIND_LABEL[kind], model: withSuggestions.find((m) => m.kind === kind) ?? null })),
    };
  }

  async choose(opportunityId: string, requested: string, kind: string, documentId: string) {
    if (!CLIENT_MODEL_KINDS.includes(kind as ClientModelKind)) throw new InvalidInputError(`Tipo de modelo inválido: ${kind} (use ${CLIENT_MODEL_KINDS.join(' ou ')})`);
    const { scope } = await this.page.get(opportunityId, requested);
    const doc = (await this.repo.documents(opportunityId, scope)).find((d) => d.documentId === documentId);
    if (!doc) throw new InvalidInputError('O modelo deve ser uma planilha vigente dos documentos do cliente deste escopo');
    return this.repo.choose(opportunityId, scope, kind as ClientModelKind, documentId);
  }

  /** Enfileira as sugestões do modelo de linguagem; uma tarefa ativa por modelo. */
  async requestSuggestions(modelId: string) {
    const model = await this.repo.get(modelId);
    if (!model) throw new NotFoundError(`Modelo ${modelId} não encontrado`);
    const key = suggestTaskKey(modelId);
    const active = await this.queue.lastByKey(key);
    if (active && (active.status === 'pending' || active.status === 'running')) return { taskId: active.id, created: false };
    const { task } = await this.queue.enqueue(SUGGEST_PRICE_MAPPING_TASK, { modelId }, { key, maxAttempts: 1 });
    await this.repo.setStatus(modelId, 'suggesting', { taskId: task.id, error: null });
    return { taskId: task.id, created: true };
  }

  /** Execução no trabalhador: lê o modelo, monta os fatos, pede as sugestões e descarta as inválidas. */
  async executeSuggestions(modelId: string) {
    const model = await this.repo.get(modelId);
    if (!model) throw new NotFoundError(`Modelo ${modelId} não encontrado`);
    try {
      const { rows, truncated } = this.files.rows(await this.files.read(model.document));
      if (!rows.some((r) => r.emptyCells.length)) throw new InvalidInputError('O modelo não tem células vazias para preencher');
      const facts = buildFacts(await this.factSets(model.opportunityId, model.scope), model.kind);
      if (!facts.length) throw new InvalidInputError('Sem fatos da planilha de custo para este escopo: indique e extraia a planilha vigente');
      const prompt = mappingPrompt(model.kind, model.document.memberPath ?? model.document.name, rows, facts, truncated);
      const out = await this.gateway.structured('suggest_price_mapping', { system: MAPPING_SYSTEM, prompt }, SUGGESTIONS,
        { opportunityId: model.opportunityId, clientModelId: modelId });
      const { valid, dropped } = validateSuggestions(out.suggestions, facts, rows);
      const saved = await this.repo.replaceSuggestions(modelId, valid);
      await this.repo.setStatus(modelId, 'suggested', { error: dropped ? `${dropped} sugestão(ões) descartada(s): fato ou célula fora das listas` : null });
      return { suggested: saved, dropped };
    } catch (e) {
      await this.repo.setStatus(modelId, 'failed', { error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }

  async decide(suggestionId: string, status: string) {
    if (!['confirmed', 'rejected', 'suggested'].includes(status)) throw new InvalidInputError('Situação inválida: use confirmed, rejected ou suggested');
    const s = await this.repo.decide(suggestionId, status as 'confirmed' | 'rejected' | 'suggested');
    if (!s) throw new NotFoundError(`Sugestão ${suggestionId} não encontrada`);
    return s;
  }

  /** Planilhas de custo com e sem REIDI e a vigente (sem repetir a mesma extração). */
  private async factSets(opportunityId: string, scope: string): Promise<FactSet[]> {
    const [prices, workbook] = await Promise.all([this.sources.prices(opportunityId, scope), this.projectSources.workbook(opportunityId, scope)]);
    const refs = [
      ...(prices.with ? [{ ref: prices.with.ref, tag: 'C' as const, label: 'com REIDI' }] : []),
      ...(prices.without ? [{ ref: prices.without.ref, tag: 'S' as const, label: 'sem REIDI' }] : []),
      ...(workbook ? [{ ref: workbook.ref, tag: 'V' as const, label: 'planilha vigente' }] : []),
    ].filter((r, i, all) => all.findIndex((x) => x.ref.extractionId === r.ref.extractionId) === i);
    return Promise.all(refs.map((r) => this.facts.set(r.ref, r.tag, r.label)));
  }

  /**
   * Cópias preenchidas para a montagem, com o campo de cada tipo (preenchido com a origem de cada célula, ou
   * pendente com o motivo) e as linhas do modelo que ficaram sem valor.
   */
  async assemblyOutputs(opportunityId: string, scope: string) {
    const [documents, models] = await Promise.all([this.repo.documents(opportunityId, scope), this.repo.list(opportunityId, scope)]);
    const files: { kind: ClientModelKind; document: ModelDocument; bytes: Uint8Array }[] = [];
    const fields: FilledField[] = [];
    const leftovers: string[] = [];
    for (const kind of CLIENT_MODEL_KINDS) {
      const label = KIND_LABEL[kind];
      const pending = (reason: string) => fields.push({ key: `client_${kind}`, label, line: null, status: 'pending', value: null, reason, source: null });
      const model = models.find((m) => m.kind === kind);
      if (!model) {
        pending(documents.some((d) => d.kind === kind)
          ? 'modelo do cliente não escolhido: escolha o modelo na tela Montar proposta'
          : `os documentos do cliente não trazem modelo de ${kind === 'prices' ? 'planilha de preços' : 'cronograma'}`);
        continue;
      }
      const confirmed = (await this.repo.suggestions(model.id)).filter((s) => s.status === 'confirmed');
      if (!confirmed.length) { pending(`nenhuma sugestão confirmada pelo orçamentista para ${model.document.name}`); continue; }
      const original = await this.files.read(model.document);
      const bytes = this.files.write(original, confirmed.map((s) => ({ sheet: s.sheet, cell: s.cell, value: s.fact.value })));
      files.push({ kind, document: model.document, bytes });
      const value = `${confirmed.length} célula(s) preenchida(s) em ${model.document.name}`;
      const terms = confirmed.map((s) => ({
        name: `${s.sheet}!${s.cell}${s.rowText ? ` (${s.rowText.slice(0, 60)})` : ''}`, value: fmtNumber(s.fact.value),
        source: { kind: 'workbook', title: s.fact.label, value: fmtNumber(s.fact.value), file: { ...(s.fact.fileId ? { id: s.fact.fileId } : {}), path: s.fact.file }, sheet: s.fact.sheet, cell: s.fact.cell, revision: s.fact.revision ?? '' } as FieldSource,
      }));
      fields.push({ key: `client_${kind}`, label, line: null, status: 'filled', value, reason: null, source: calculated(label, value, 'células confirmadas pelo orçamentista, com o valor do fato da planilha de custo', terms) });
      const open = unfilledRows(this.files.rows(original).rows, confirmed);
      for (const r of open.slice(0, MAX_LEFTOVERS)) leftovers.push(`${label}: ${r}`);
      if (open.length > MAX_LEFTOVERS) leftovers.push(`${label}: mais ${open.length - MAX_LEFTOVERS} linha(s) sem valor`);
    }
    return { files, fields, leftovers };
  }
}
