import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { OpportunityQueries } from '../../inventory/application/opportunity-queries.js';
import { EXTRACTION_TASK, extractionTaskKey, type ExtractionPayload } from './task-types.js';

/** Põe na fila a extração da planilha vigente do escopo. `force` refaz mesmo uma versão já extraída. */
@Injectable()
export class RequestExtraction {
  constructor(private readonly opportunities: OpportunityQueries, @Inject(TASK_QUEUE) private readonly queue: TaskQueue) {}

  async execute(opportunityId: string, scope = '', force = false) {
    const o = await this.opportunities.get(opportunityId);
    const current = o.selections.find((s) => s.scope === scope && s.role === 'current');
    if (!current) throw new InvalidInputError(`Indique a planilha vigente${scope ? ` do escopo "${scope}"` : ''} antes de extrair.`);
    const payload: ExtractionPayload = { opportunityId: o.id, scope, fileId: current.fileId, force };
    const { task, created } = await this.queue.enqueue(EXTRACTION_TASK, payload, { key: extractionTaskKey(current.fileId), maxAttempts: 2 });
    return { task: { id: task.id, status: task.status }, created };
  }
}
