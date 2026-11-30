import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { quoteMatches } from '../../model-gateway/domain/sourced-answer.js';
import { isDefaultSelection } from '../domain/document-selection.js';
import {
  COMPLIANCE_VALUES, NO_COST_WORKBOOK, REQUIREMENT_CATEGORIES, RISK_RESPONSIBLES, requirementKey,
  type Compliance, type RequirementCategory, type RiskResponsible, type WorkbookFact,
} from '../domain/requirement.js';
import { factLine, selectFacts } from '../domain/workbook-facts.js';
import {
  ANALYZE_RFP_TASK, RFP_ANALYSIS_REPOSITORY, RFP_SOURCE_READER, WORKBOOK_FACTS_READER, rfpTaskKey,
  type ClientDocument, type DocumentChunk, type NewRequirement, type NewRisk, type RfpAnalysisRepository, type RfpSourceReader, type WorkbookFactsReader,
} from './ports.js';

const BATCH_CHARS = 40_000;
const COMPLIANCE_BATCH = 15;

const EXTRACTION = z.object({
  requirements: z.array(z.object({
    passage: z.number().int(), quote: z.string(), text: z.string(),
    category: z.enum(REQUIREMENT_CATEGORIES as [RequirementCategory, ...RequirementCategory[]]),
  })),
  risks: z.array(z.object({
    passage: z.number().int(), quote: z.string(), text: z.string(),
    responsible: z.enum(RISK_RESPONSIBLES as [RiskResponsible, ...RiskResponsible[]]), limit: z.string().nullable(),
  })),
});

const ASSESSMENT = z.object({
  items: z.array(z.object({
    requirement: z.number().int(),
    status: z.enum(COMPLIANCE_VALUES as [Compliance, ...Compliance[]]),
    justification: z.string(),
    facts: z.array(z.string()),
  })),
});

const EXTRACT_SYSTEM = `Você lê documentos do cliente de uma concorrência para construção de linhas de transmissão e lista as exigências que a proposta precisa atender e os riscos atribuídos às partes.
Regras:
- Cada item informa o número do trecho e copia literalmente, do trecho, um texto curto que o comprova (no idioma original).
- Exigência: obrigação ou condição para a contratada ou para a proposta (prazos, ensaios, quantidades, materiais, garantias, seguros, multas, pagamento, documentação, equipe, SMS e meio ambiente). Categoria: technical, commercial, contractual ou hse.
- Risco: evento incerto, quem arca com ele (contractor, client, shared ou not_defined) e o limite, se o texto disser; sem limite no texto, limit null.
- Escreva "text" em português, curto (até 30 palavras), sem opinião.
- Não invente, não resuma o documento e ignore sumários, cabeçalhos, rodapés e listas de distribuição. Sem exigências nem riscos, devolva listas vazias.`;

const ASSESS_SYSTEM = `Você compara exigências do cliente com os fatos da planilha de custo da proposta, para sugerir o atendimento ao orçamentista.
- complies: os fatos mostram que a planilha considera a exigência; ou a exigência é uma obrigação que a proposta assume sem custo ou quantidade próprios (comunicação, documentação, conduta, cumprimento de normas) e nenhum fato a contradiz — nesse caso diga "sem fato contrário na planilha".
- deviation: os fatos mostram valor, quantidade, prazo ou condição diferente da exigência.
- to_clarify: a exigência é ambígua ou contraditória, depende de informação que o cliente não deu, ou tem custo, quantidade ou prazo próprios que a planilha deveria considerar e nenhum fato mostra. São estas que vão para a lista de questionamentos ou de verificação.
Cite em "facts" só os identificadores dos fatos que sustentam a conclusão (por exemplo "F12"); não cite fatos sem relação. Justificativa em português, curta, com os números comparados. Nunca estime valores. É uma sugestão: o orçamentista decide.`;

export interface GenerationOutcome { analysisId: string; requirements: number; risks: number; discarded: number }

/** Gera a matriz de exigências e riscos do RFP (tarefa da fila analyze_rfp). */
@Injectable()
export class GenerateRfpAnalysis {
  private readonly log = new Logger('GenerateRfpAnalysis');

  constructor(
    @Inject(RFP_SOURCE_READER) private readonly sources: RfpSourceReader,
    @Inject(WORKBOOK_FACTS_READER) private readonly workbook: WorkbookFactsReader,
    @Inject(RFP_ANALYSIS_REPOSITORY) private readonly analyses: RfpAnalysisRepository,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  /** Documentos candidatos do escopo, com a marcação da seleção padrão. */
  async candidates(opportunityId: string, scope: string) {
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const docs = await this.sources.clientDocuments(opportunityId, scope);
    return docs.map((d) => ({ ...d, defaultSelected: isDefaultSelection(d) }));
  }

  /** Põe a geração na fila; sem lista, usa a seleção padrão. */
  async request(opportunityId: string, scope: string, documentIds?: string[]) {
    const candidates = await this.candidates(opportunityId, scope);
    const ids = documentIds ?? candidates.filter((d) => d.defaultSelected).map((d) => d.id);
    const known = new Set(candidates.map((d) => d.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) throw new InvalidInputError(`Documentos fora dos documentos do cliente vigentes deste escopo: ${unknown.join(', ')}`);
    if (!ids.length) throw new InvalidInputError('Selecione ao menos um documento do cliente');
    const key = rfpTaskKey(opportunityId, scope);
    const active = await this.queue.lastByKey(key);
    if (active && (active.status === 'pending' || active.status === 'running')) {
      return { analysisId: String((active.payload as { analysisId: string }).analysisId), taskId: active.id, created: false };
    }
    const analysisId = await this.analyses.create({ opportunityId, scope, documentIds: [...new Set(ids)] });
    const { task } = await this.queue.enqueue(ANALYZE_RFP_TASK, { analysisId }, { key, maxAttempts: 1 });
    await this.analyses.attachTask(analysisId, task.id);
    return { analysisId, taskId: task.id, created: true };
  }

  async execute(analysisId: string): Promise<GenerationOutcome> {
    const a = await this.analyses.get(analysisId);
    if (!a) throw new NotFoundError(`Análise ${analysisId} não encontrada`);
    try {
      const workbook = await this.workbook.current(a.opportunityId, a.scope);
      await this.analyses.start(analysisId, workbook?.extractionId ?? null);
      const docs = (await this.sources.clientDocuments(a.opportunityId, a.scope)).filter((d) => a.documentIds.includes(d.id));
      const requirements: NewRequirement[] = [];
      const risks: NewRisk[] = [];
      const seen = new Set<string>();
      let discarded = 0;
      const errors: string[] = [];
      for (const [i, doc] of docs.entries()) {
        await this.analyses.progress(analysisId, { step: 'extraction', document: i + 1, documents: docs.length, name: doc.name });
        try {
          const r = await this.extract(analysisId, doc, await this.sources.chunks([doc.id]));
          discarded += r.discarded;
          for (const req of r.requirements) {
            const key = requirementKey(`${doc.fileId}|${doc.memberPath}`, req.text);
            if (!seen.has(key)) { seen.add(key); requirements.push(req); }
          }
          risks.push(...r.risks);
        } catch (e) {
          errors.push(`${doc.name}: ${(e as Error).message}`);
          this.log.warn(`Análise ${analysisId}, documento ${doc.id}: ${(e as Error).message}`);
        }
      }
      if (docs.length && errors.length === docs.length) throw new Error(`nenhum documento pôde ser lido pelo modelo (${errors[0]})`);
      await this.analyses.progress(analysisId, { step: 'compliance', requirements: requirements.length, errors });
      await this.assess(analysisId, requirements, workbook?.facts ?? null);
      await this.inheritConfirmations(a.opportunityId, a.scope, requirements);
      await this.analyses.complete(analysisId, { requirements, risks, discarded });
      if (errors.length) await this.analyses.progress(analysisId, { step: 'done', errors });
      return { analysisId, requirements: requirements.length, risks: risks.length, discarded };
    } catch (e) {
      await this.analyses.fail(analysisId, (e as Error).message);
      throw e;
    }
  }

  /** Trechos do documento em lotes numerados; cada item volta conferido contra o trecho citado. */
  private async extract(analysisId: string, doc: ClientDocument, chunks: DocumentChunk[]) {
    const requirements: NewRequirement[] = [];
    const risks: NewRisk[] = [];
    let discarded = 0;
    for (const batch of batches(chunks, BATCH_CHARS)) {
      const prompt = `Documento: ${doc.name}${doc.revision ? ` (revisão ${doc.revision})` : ''}\n\n${batch.map((c, i) => `[${i + 1}] ${c.locator}\n${c.content}`).join('\n\n')}`;
      const r = await this.gateway.structured('extract_requirements', { system: EXTRACT_SYSTEM, prompt }, EXTRACTION, { rfpAnalysisId: analysisId, documentId: doc.id });
      const source = (passage: number, quote: string) => {
        const c = batch[passage - 1];
        if (!c || !quoteMatches(c.content, quote)) { discarded++; return null; }
        return { documentId: doc.id, fileId: doc.fileId, memberPath: doc.memberPath, documentName: doc.name, chunkId: c.id, locator: c.locator, quote: quote.trim() };
      };
      for (const x of r.requirements) {
        const s = source(x.passage, x.quote);
        if (s && x.text.trim()) requirements.push({
          ...s, category: x.category, text: x.text.trim(), compliance: 'to_clarify', complianceOrigin: 'suggested', suggestedCompliance: 'to_clarify',
          justification: null, workbookFacts: [], confirmedAt: null, note: null,
        });
      }
      for (const x of r.risks) {
        const s = source(x.passage, x.quote);
        if (s && x.text.trim()) risks.push({ ...s, text: x.text.trim(), responsible: x.responsible, limit: x.limit?.trim() || null });
      }
    }
    return { requirements, risks, discarded };
  }

  /** Sugestão de atendimento com os fatos da planilha vigente; sem planilha, tudo fica "A esclarecer" com o motivo. */
  private async assess(analysisId: string, requirements: NewRequirement[], facts: WorkbookFact[] | null) {
    if (!facts) {
      for (const r of requirements) Object.assign(r, { compliance: 'to_clarify', suggestedCompliance: 'to_clarify', justification: NO_COST_WORKBOOK });
      return;
    }
    for (let i = 0; i < requirements.length; i += COMPLIANCE_BATCH) {
      await this.analyses.progress(analysisId, { step: 'compliance', assessed: i, requirements: requirements.length });
      const batch = requirements.slice(i, i + COMPLIANCE_BATCH);
      const perItem = batch.map((r) => selectFacts(r.text, facts));
      const byId = new Map(perItem.flat().map((f) => [f.id, f]));
      const prompt = batch.map((r, j) => `Exigência ${j + 1} (${r.category}): ${r.text}\nFonte: ${r.documentName} · ${r.locator}\nFatos da planilha:\n${perItem[j].map(factLine).join('\n') || '(nenhum fato próximo)'}`).join('\n\n');
      let items: z.infer<typeof ASSESSMENT>['items'] = [];
      let failure: string | null = null;
      try {
        items = (await this.gateway.structured('assess_compliance', { system: ASSESS_SYSTEM, prompt }, ASSESSMENT, { rfpAnalysisId: analysisId })).items;
      } catch (e) {
        failure = (e as Error).message;
      }
      batch.forEach((r, j) => {
        const it = items.find((x) => x.requirement === j + 1);
        if (!it) {
          Object.assign(r, { compliance: 'to_clarify', suggestedCompliance: 'to_clarify', justification: failure ? `avaliação indisponível: ${failure}` : 'sem avaliação do modelo' });
          return;
        }
        const used = it.facts.map((id) => byId.get(id)).filter((f): f is WorkbookFact => !!f);
        Object.assign(r, { compliance: it.status, suggestedCompliance: it.status, justification: it.justification.trim(), workbookFacts: used });
      });
    }
  }

  /** As confirmações das gerações anteriores valem para a mesma exigência do mesmo documento. */
  private async inheritConfirmations(opportunityId: string, scope: string, requirements: NewRequirement[]) {
    const confirmed = new Map((await this.analyses.confirmations(opportunityId, scope)).map((c) => [c.key, c]));
    for (const r of requirements) {
      const c = confirmed.get(requirementKey(`${r.fileId}|${r.memberPath}`, r.text));
      if (c) Object.assign(r, { compliance: c.compliance, complianceOrigin: 'confirmed', confirmedAt: c.confirmedAt, note: c.note });
    }
  }
}

/** Trechos em lotes de até `max` caracteres, sem partir um trecho. */
export function batches<T extends { content: string }>(chunks: T[], max: number): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let len = 0;
  for (const c of chunks) {
    if (cur.length && len + c.content.length > max) { out.push(cur); cur = []; len = 0; }
    cur.push(c); len += c.content.length;
  }
  if (cur.length) out.push(cur);
  return out;
}
