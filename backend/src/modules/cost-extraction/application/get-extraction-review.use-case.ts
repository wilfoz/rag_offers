import { Inject, Injectable } from '@nestjs/common';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { OpportunityQueries } from '../../inventory/application/opportunity-queries.js';
import { EXTRACTION_REPOSITORY, type ExtractionRepository } from './ports.js';
import { extractionTaskKey } from './task-types.js';

/**
 * Conferência da extração do escopo (tela Planilha vigente): a última extração da planilha vigente, se ela
 * corresponde à versão atual do arquivo, a tarefa em andamento e a situação da carga inicial.
 */
@Injectable()
export class GetExtractionReview {
  constructor(
    private readonly opportunities: OpportunityQueries,
    @Inject(EXTRACTION_REPOSITORY) private readonly extractions: ExtractionRepository,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  async execute(opportunityId: string, scope = '') {
    const o = await this.opportunities.get(opportunityId);
    const selection = o.selections.find((s) => s.scope === scope && s.role === 'current') ?? null;
    let extraction = null, task = null, findings: Awaited<ReturnType<ExtractionRepository['findings']>> = [];
    if (selection) {
      const latest = await this.extractions.latest(o.id, scope, selection.fileId);
      const file = await this.opportunities.locateFile(selection.fileId).catch(() => null);
      const isCurrent = !!(latest && file && latest.status === 'completed'
        && latest.fileModifiedAt.getTime() === file.modifiedAt.getTime() && latest.fileSize === file.size);
      extraction = latest ? { ...latest, isCurrent } : null;
      const t = await this.queue.lastByKey(extractionTaskKey(selection.fileId));
      task = t ? { id: t.id, status: t.status, attempts: t.attempts, error: t.error } : null;
      const completed = await this.extractions.latestCompletedId(o.id, scope, selection.fileId);
      findings = completed ? await this.extractions.findings(completed, 300) : [];
    }
    return {
      scope, selection, extraction, task, findings,
      initialLoad: await this.extractions.initialLoad(o.folder, scope),
      history: await this.extractions.history(o.id, scope),
    };
  }
}
