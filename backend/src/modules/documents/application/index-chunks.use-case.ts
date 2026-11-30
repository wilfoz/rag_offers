import { Inject, Injectable } from '@nestjs/common';
import { MODEL_GATEWAY, ModelConfigurationError, type ModelGateway } from '../../model-gateway/application/ports.js';
import { CHUNK_VECTOR_REPOSITORY, type ChunkVectorRepository } from './ports.js';

const BATCH = 100;

export interface IndexOutcome { embedded: number; pending: number; blocked: string | null }

/** Gera os vetores dos trechos pendentes pela camada de modelos e grava modelo e dimensão com cada vetor. */
@Injectable()
export class IndexChunks {
  constructor(
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(CHUNK_VECTOR_REPOSITORY) private readonly vectors: ChunkVectorRepository,
  ) {}

  /** Motivo que impede gravar vetores agora (índice de outro modelo, em reindexação ou camada sem configuração). */
  async blocker(): Promise<string | null> {
    const cfg = this.gateway.embeddingModel();
    const errors = this.gateway.status().errors.filter((e) => e.startsWith('Tarefa embed_documents'));
    if (errors.length) return errors.join('; ');
    const index = await this.vectors.indexState();
    if (!index) return null;
    if (index.model !== cfg.model || index.dimension !== cfg.dimension) {
      return `o índice usa ${index.model} (${index.dimension} dimensões) e a configuração pede ${cfg.model} (${cfg.dimension}); reindexe`;
    }
    if (index.columnDimension !== cfg.dimension) return `a coluna de vetores tem ${index.columnDimension} dimensões; reindexe`;
    return null;
  }

  async execute(options: { documentIds?: string[]; context?: Record<string, unknown>; allowReindexing?: boolean } = {}): Promise<IndexOutcome> {
    const cfg = this.gateway.embeddingModel();
    const index = await this.vectors.indexState();
    if (!index) await this.vectors.setIndex(cfg.model, cfg.dimension, 'ready');
    const blocked = await this.blocker();
    if (blocked || (index?.status === 'reindexing' && !options.allowReindexing)) {
      return { embedded: 0, pending: await this.vectors.countPending(cfg.model), blocked: blocked ?? 'reindexação em andamento' };
    }
    let embedded = 0;
    for (;;) {
      const batch = await this.vectors.pendingChunks(cfg.model, BATCH, options.documentIds);
      if (!batch.length) break;
      let result;
      try {
        result = await this.gateway.embed(batch.map((c) => c.content), 'document', options.context ?? {});
      } catch (e) {
        if (e instanceof ModelConfigurationError) return { embedded, pending: await this.vectors.countPending(cfg.model), blocked: e.message };
        throw e;
      }
      await this.vectors.saveVectors(batch.map((c, i) => ({ id: c.id, documentId: c.documentId, vector: result.vectors[i], chars: c.content.length })), result.model, result.dimension);
      embedded += batch.length;
    }
    return { embedded, pending: 0, blocked: null };
  }
}
