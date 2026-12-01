import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { OutputStore } from '../../../shared/application/output-store.port.js';
import { splitRef, type FieldSource } from '../../../shared/domain/value-source.js';
import { ConflictError, InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { PROJECT_SOURCE_READER, type ProjectSourceReader } from '../../project-page/application/ports.js';
import { ProjectPageQueries } from '../../project-page/application/project-page.queries.js';
import {
  FORM_FIELDS, FORM_IDS, FORM_TITLE, contractFormAllowed, formValues, type FormData, type FormId,
} from '../domain/form-map.js';
import { RISK_SYSTEM, riskPrompt, validateProposals } from '../domain/form-risks.js';
import {
  FORM_FILLER, FORM_OUTPUT_STORE, FORM_REPOSITORY, FORM_RISK_REPOSITORY, FORM_SOURCE_READER, FORM_TEMPLATE_STORE, PROPOSE_FORM_RISKS_TASK,
  type FormFiller, type FormRepository, type FormRiskRepository, type FormSourceReader, type FormTemplateStore,
} from './ports.js';

const PROPOSALS = z.object({ rows: z.array(z.object({ topic: z.string(), ids: z.array(z.string()), summary: z.string() })) });

export const formRisksTaskKey = (opportunityId: string, scope: string) => `${PROPOSE_FORM_RISKS_TASK}:${opportunityId}:${scope}`;

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
const fmtNumber = (v: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

/** Subpasta de saída segura: relativa, sem "..". */
function safeFolder(folder: string): string | null {
  const parts = folder.replace(/\\/g, '/').split('/').map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.some((p) => p === '..' || p === '.' || /[<>:"|?*\u0000-\u001f]/.test(p))) return null;
  return parts.join('/');
}

/**
 * Fichas FI.ELN.GEN-06.06: valores da base com a fonte, riscos propostos a partir do RFP e das abas Risk{n} e
 * geração da ficha como arquivo novo na pasta de saída.
 */
@Injectable()
export class OpportunityForms {
  constructor(
    private readonly page: ProjectPageQueries,
    @Inject(PROJECT_SOURCE_READER) private readonly projectSources: ProjectSourceReader,
    @Inject(FORM_SOURCE_READER) private readonly sources: FormSourceReader,
    @Inject(FORM_RISK_REPOSITORY) private readonly riskRuns: FormRiskRepository,
    @Inject(FORM_REPOSITORY) private readonly forms: FormRepository,
    @Inject(FORM_TEMPLATE_STORE) private readonly templates: FormTemplateStore,
    @Inject(FORM_FILLER) private readonly filler: FormFiller,
    @Inject(FORM_OUTPUT_STORE) private readonly output: OutputStore,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  /** Valores, ficha a ficha, com a fonte; riscos propostos; fichas já geradas; disponibilidade de cada ficha. */
  async view(opportunityId: string, requested: string) {
    const ctx = await this.context(opportunityId, requested);
    const values = formValues(ctx.data);
    const [templates, run, generated] = await Promise.all([
      Promise.all(FORM_IDS.map(async (f) => [f, (await this.templates.read(f))?.name ?? null] as const)),
      this.riskRuns.latestRun(opportunityId, ctx.scope), this.forms.list(opportunityId, ctx.scope),
    ]);
    const contract = contractFormAllowed(ctx.result);
    return {
      scope: ctx.scope, scopes: ctx.scopes, opportunity: ctx.opportunity, result: ctx.result,
      defaultFolder: [slug(ctx.opportunity.folder), ctx.scope ? slug(ctx.scope) : null, 'Fichas'].filter(Boolean).join('/'),
      forms: FORM_IDS.map((form) => {
        const template = templates.find(([f]) => f === form)![1];
        const blocked = !template ? `Template da ficha ${form} não disponível em templates/fichas: a equipe fornece a ficha em branco`
          : form === 'C' && !contract.allowed ? contract.reason : null;
        return {
          form, title: FORM_TITLE[form], template, blocked, hasRisks: form !== 'A',
          fields: FORM_FIELDS[form].filter((f) => f.kind === 'data').map((f) => values.get(f.key) ?? { key: f.key, title: f.title, value: null, reason: 'sem fonte na base', source: null })
            .map((v, i) => ({ ...v, title: FORM_FIELDS[form].filter((f) => f.kind === 'data')[i].title })),
          manual: FORM_FIELDS[form].filter((f) => f.kind === 'manual').map((f) => f.title),
        };
      }),
      riskRun: run, risks: run ? await this.riskRuns.risks(run.id) : [],
      generated,
    };
  }

  /** Enfileira a proposta de riscos; uma tarefa ativa por oportunidade e escopo. */
  async requestRisks(opportunityId: string, requested: string) {
    const { scope } = await this.page.get(opportunityId, requested);
    const key = formRisksTaskKey(opportunityId, scope);
    const active = await this.queue.lastByKey(key);
    if (active && (active.status === 'pending' || active.status === 'running')) {
      const run = await this.riskRuns.latestRun(opportunityId, scope);
      return { runId: run?.id ?? null, taskId: active.id, created: false };
    }
    const runId = await this.riskRuns.createRun(opportunityId, scope);
    const { task } = await this.queue.enqueue(PROPOSE_FORM_RISKS_TASK, { runId }, { key, maxAttempts: 1 });
    await this.riskRuns.setTask(runId, task.id);
    return { runId, taskId: task.id, created: true };
  }

  /** Execução no trabalhador: riscos de origem, sugestão do modelo e validação dos identificadores. */
  async executeRisks(runId: string) {
    const run = await this.riskRuns.run(runId);
    if (!run) throw new NotFoundError(`Proposta de riscos ${runId} não encontrada`);
    await this.riskRuns.start(runId);
    try {
      const workbook = await this.projectSources.workbook(run.opportunityId, run.scope);
      const { candidates, rfpAnalysisId } = await this.sources.riskCandidates(run.opportunityId, run.scope, workbook?.ref ?? null);
      if (!candidates.length) throw new InvalidInputError('Sem riscos de origem: gere a análise do RFP ou extraia a planilha vigente (abas Risk{n})');
      const out = await this.gateway.structured('propose_form_risks', { system: RISK_SYSTEM, prompt: riskPrompt(candidates) }, PROPOSALS,
        { opportunityId: run.opportunityId, formRiskRunId: runId });
      const { valid, dropped } = validateProposals(out.rows, candidates);
      await this.riskRuns.finish(runId, { rfpAnalysisId, extractionId: workbook?.ref.extractionId ?? null, candidates: candidates.length, dropped, proposals: valid });
      return { runId, proposed: valid.length, dropped };
    } catch (e) {
      await this.riskRuns.fail(runId, e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  async setDiscarded(riskId: string, discarded: boolean) {
    const r = await this.riskRuns.setDiscarded(riskId, discarded);
    if (!r) throw new NotFoundError(`Risco ${riskId} não encontrado`);
    return r;
  }

  /** Gera a ficha como arquivo novo; nunca sobrescreve. */
  async generate(opportunityId: string, requested: string, form: string, folderInput?: string) {
    if (!FORM_IDS.includes(form as FormId)) throw new InvalidInputError(`Ficha inválida: ${form} (use A, B ou C)`);
    const id = form as FormId;
    const ctx = await this.context(opportunityId, requested);
    const template = await this.templates.read(id);
    if (!template) throw new InvalidInputError(`Template da ficha ${id} não disponível em templates/fichas: a equipe fornece a ficha em branco`);
    if (id === 'C') { const c = contractFormAllowed(ctx.result); if (!c.allowed) throw new ConflictError(c.reason!); }
    const folder = safeFolder(folderInput?.trim() || [slug(ctx.opportunity.folder), ctx.scope ? slug(ctx.scope) : null, 'Fichas'].filter(Boolean).join('/'));
    if (!folder) throw new InvalidInputError('Pasta de destino inválida: use uma subpasta relativa, sem ".."');

    const run = id === 'A' ? null : await this.riskRuns.latestRun(opportunityId, ctx.scope);
    const risks = run?.status === 'completed'
      ? (await this.riskRuns.risks(run.id)).filter((r) => !r.discarded).map((r) => ({ topic: r.topic, summary: r.summary, refs: r.sources.map((s) => s.ref) }))
      : [];
    const r = this.filler.fill(template.bytes, id, formValues(ctx.data), risks);
    const code = ctx.data.opportunity.code ?? ctx.opportunity.folder.split(/\s+-\s+/)[0];
    const project = ctx.data.page.find((f) => f.key === 'project' && f.status === 'filled')?.value ?? ctx.opportunity.project ?? '';
    const fileName = `${safeName(`FI.ELN.GEN-06.06${id} ${code} ${project}${ctx.scope ? ` ${ctx.scope}` : ''}`).slice(0, 150)}.docx`;
    if ((await this.output.existing(folder, [fileName])).length) {
      throw new ConflictError(`Já existe ${fileName} em ${folder}: indique outra pasta; nenhum arquivo foi gravado.`);
    }
    await this.output.writeAll(folder, [{ name: fileName, bytes: r.bytes }]);
    // Campos manuais cujo rótulo não está na ficha também entram como pendência (os de dado já vêm em r.fields).
    const dataLabels = new Set(FORM_FIELDS[id].filter((f) => f.kind === 'data').map((f) => f.label));
    const fields = [...r.fields, ...r.unmatched.filter((l) => !dataLabels.has(l))
      .map((l) => ({ key: `unmatched:${l}`, title: l, value: null, reason: 'rótulo não encontrado na ficha', source: null, status: 'pending' as const }))];
    return this.forms.save({ opportunityId, scope: ctx.scope, form: id, folder, fileName, fields, manual: r.manual, riskRunId: run?.status === 'completed' ? run.id : null, risks: r.risks });
  }

  async file(formId: string) {
    const f = await this.forms.get(formId);
    if (!f) throw new NotFoundError(`Ficha ${formId} não encontrada`);
    return { name: f.fileName, bytes: await this.output.read(f.folder, f.fileName) };
  }

  /** Página do projeto, planilha vigente, economia da planilha e valor estimado do Controle de Ofertas. */
  private async context(opportunityId: string, requested: string) {
    const page = await this.page.get(opportunityId, requested);
    const workbook = await this.projectSources.workbook(opportunityId, page.scope);
    const economics = workbook ? await this.sources.economics(workbook.ref) : { saleTotal: null, grossMarginPct: null, workbook: null };
    const cur = page.offerControl.current;
    const imported = page.offerControl.lastImport;
    let budget: FormData['budget'] = null;
    const budgetText = cur?.estimatedValue != null ? `BRL ${fmtNumber(cur.estimatedValue)}` : cur?.valueText?.trim() || null;
    if (cur && budgetText && imported) {
      const { sheet, cell } = splitRef(cur.source);
      const source: FieldSource = { kind: 'workbook', title: 'Valor estimado no Controle de Ofertas', value: budgetText, file: { path: imported.fileName }, sheet, cell, revision: 'Controle de Ofertas', extractedAt: new Date(imported.importedAt).toISOString() };
      budget = { value: budgetText, source };
    }
    const data: FormData = { opportunity: { folder: page.opportunity.folder, code: page.opportunity.code }, page: page.fields, workbook, economics, budget };
    return { scope: page.scope, scopes: page.scopes, opportunity: page.opportunity, result: page.offerControl.result, data };
  }
}
