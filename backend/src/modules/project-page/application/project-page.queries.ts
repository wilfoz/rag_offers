import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { ANALYZE_FILE_TASK, analysisTaskKey } from '../../inventory/application/task-types.js';
import { OfferControlQueries } from '../../offer-control/application/offer-control-queries.js';
import { buildPageFields, type OfferRevision } from '../domain/page-fields.js';
import { PROJECT_FIELD_REPOSITORY, PROJECT_SOURCE_READER, type ProjectFieldRepository, type ProjectSourceReader } from './ports.js';

/** "FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx · PROGRAMACIÓN!A2075" → arquivo, aba e célula. */
export function offerSource(source: string): { fileName: string; sheet: string; cell: string } {
  const i = source.lastIndexOf(' · ');
  const fileName = i > 0 ? source.slice(0, i) : source;
  const ref = i > 0 ? source.slice(i + 3) : '';
  const j = ref.lastIndexOf('!');
  return { fileName, sheet: j > 0 ? ref.slice(0, j) : ref, cell: j > 0 ? ref.slice(j + 1) : '' };
}

/** Página do projeto: campos por seção com a origem, pendências e a situação no Controle de Ofertas. */
@Injectable()
export class ProjectPageQueries {
  constructor(
    @Inject(PROJECT_SOURCE_READER) private readonly sources: ProjectSourceReader,
    @Inject(PROJECT_FIELD_REPOSITORY) private readonly runs: ProjectFieldRepository,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    private readonly offers: OfferControlQueries,
  ) {}

  private async offerControl(opportunityId: string) {
    try { return await this.offers.forOpportunity(opportunityId); } catch { return null; }
  }

  async get(opportunityId: string, requested: string) {
    const opportunity = await this.sources.opportunity(opportunityId);
    if (!opportunity) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const scopes = await this.sources.scopes(opportunityId);
    // Sem escopo pedido num estudo de leilão: o primeiro lote.
    const scope = scopes.includes(requested) ? requested : requested === '' ? scopes[0] : null;
    if (scope === null) throw new InvalidInputError(`Escopo "${requested}" fora da oportunidade (${scopes.map((s) => s || 'geral').join(', ')})`);
    const control = await this.offerControl(opportunityId);
    const own = control?.scopes.find((s) => s.scope === scope) ?? null;
    const current = own?.current ?? null;
    const offer: OfferRevision | null = current ? {
      client: current.client, project: current.project?.split('\n')[0]?.trim() || null, deliveryDate: current.deliveryDate, status: current.status,
      ...offerSource(current.source), importedAt: control?.lastImport?.importedAt ? new Date(control.lastImport.importedAt).toISOString() : null,
    } : null;
    const [workbook, firstDelivery, latestRun, completed] = await Promise.all([
      this.sources.workbook(opportunityId, scope), this.sources.firstDelivery(opportunityId, scope),
      this.runs.latestRun(opportunityId, scope), this.runs.lastCompletedRun(opportunityId, scope),
    ]);
    // Durante um novo preenchimento, a página segue mostrando o último concluído.
    const shown = completed ?? latestRun;
    const documentFields = completed ? await this.runs.fields(completed.id) : [];
    const { fields, sections } = buildPageFields({ opportunity, workbook, offer, firstDelivery, run: shown, documentFields });
    return {
      opportunity, scope, scopes, workbook: workbook?.ref ?? null,
      fieldRun: latestRun ? { id: latestRun.id, status: latestRun.status, createdAt: latestRun.createdAt, finishedAt: latestRun.finishedAt, error: latestRun.error, found: latestRun.found, fields: latestRun.fields, rejected: latestRun.rejected } : null,
      sections, fields,
      pendingList: fields.filter((f) => f.status === 'pending').map((f) => ({ key: f.key, section: f.section, label: f.label, reason: f.reason })),
      offerControl: own ? {
        lastImport: control?.lastImport ?? null, codes: own.codes, current: own.current, result: own.result, warning: own.warning,
        revisions: own.revisions, noRecord: own.noRecord, ambiguous: own.ambiguous,
      } : { lastImport: control?.lastImport ?? null, codes: [], current: null, result: null, warning: null, revisions: [], noRecord: true, ambiguous: null },
    };
  }

  /** Põe na fila a análise dos arquivos pendentes da oportunidade (oportunidade ainda não analisada). */
  async startAnalysis(opportunityId: string) {
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const files = await this.sources.pendingFiles(opportunityId);
    const queued = files.length ? await this.queue.enqueueMany(ANALYZE_FILE_TASK, files.map((id) => ({ payload: { fileId: id }, key: analysisTaskKey(id) }))) : 0;
    return { pending: files.length, queued };
  }
}
