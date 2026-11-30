import { Inject, Injectable } from '@nestjs/common';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { IndexChunks } from './index-chunks.use-case.js';
import { CHUNK_VECTOR_REPOSITORY, type ChunkVectorRepository } from './ports.js';
import { REINDEX_TASK, REINDEX_TASK_KEY } from './task-types.js';

/** Reindexação completa: troca o modelo do índice, apaga os vetores de outro modelo e recalcula todos. */
@Injectable()
export class Reindex {
  constructor(
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(CHUNK_VECTOR_REPOSITORY) private readonly vectors: ChunkVectorRepository,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    private readonly index: IndexChunks,
  ) {}

  async request() {
    const cfg = this.gateway.embeddingModel();
    await this.vectors.setIndex(cfg.model, cfg.dimension, 'reindexing');
    const { task } = await this.queue.enqueue(REINDEX_TASK, { model: cfg.model, dimension: cfg.dimension }, { key: REINDEX_TASK_KEY });
    return { taskId: task.id, model: cfg.model, dimension: cfg.dimension };
  }

  async execute() {
    const cfg = this.gateway.embeddingModel();
    const state = await this.vectors.indexState();
    await this.vectors.setIndex(cfg.model, cfg.dimension, 'reindexing');
    if (state && state.columnDimension !== cfg.dimension) await this.vectors.resizeColumn(cfg.dimension);
    const cleared = await this.vectors.clearVectorsNotFrom(cfg.model, cfg.dimension);
    const outcome = await this.index.execute({ context: { reindex: true }, allowReindexing: true });
    if (!outcome.blocked) await this.vectors.setIndex(cfg.model, cfg.dimension, 'ready');
    return { cleared, ...outcome };
  }

  async status() {
    const cfg = this.gateway.embeddingModel();
    const state = await this.vectors.indexState();
    return { configured: cfg, index: state, pending: await this.vectors.countPending(cfg.model), blocked: await this.index.blocker() };
  }
}
