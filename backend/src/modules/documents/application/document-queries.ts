import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { DOCUMENT_READ_MODEL, type DocumentReadModel } from './ports.js';
import { ANALYZE_FILE_TASK, analysisTaskKey } from './task-types.js';

@Injectable()
export class DocumentQueries {
  constructor(@Inject(DOCUMENT_READ_MODEL) private readonly read: DocumentReadModel, @Inject(TASK_QUEUE) private readonly queue: TaskQueue) {}

  list(opportunityId: string, filter: { kind?: string; currentOnly?: boolean; includeDuplicates?: boolean }) {
    return this.read.list(opportunityId, filter);
  }

  summary(opportunityId: string) {
    return this.read.summary(opportunityId);
  }

  async get(documentId: string) {
    const d = await this.read.get(documentId);
    if (!d) throw new NotFoundError(`Documento ${documentId} não encontrado`);
    return d;
  }

  /** Põe o arquivo de novo na fila de análise (por exemplo depois de instalar o OCR ou de trocar o limite). */
  async requestAnalysis(fileId: string) {
    const { task, created } = await this.queue.enqueue(ANALYZE_FILE_TASK, { fileId }, { key: analysisTaskKey(fileId) });
    return { taskId: task.id, created };
  }
}
