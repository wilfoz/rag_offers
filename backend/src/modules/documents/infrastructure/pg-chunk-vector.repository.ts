import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { ChunkVectorRepository, EmbeddingIndexState } from '../application/ports.js';

export const toVectorLiteral = (v: number[]) => `[${v.map((x) => (Number.isFinite(x) ? x : 0)).join(',')}]`;

@Injectable()
export class PgChunkVectorRepository implements ChunkVectorRepository {
  constructor(private readonly db: Database) {}

  async columnDimension(): Promise<number> {
    const r = await this.db.query<{ dim: number }>(
      `SELECT atttypmod AS dim FROM pg_attribute WHERE attrelid = 'document_chunk'::regclass AND attname = 'embedding'`,
    );
    return Number(r.rows[0]?.dim ?? 0);
  }

  async indexState(): Promise<EmbeddingIndexState | null> {
    const r = (await this.db.query<{ model: string; dimension: number; status: 'ready' | 'reindexing' }>('SELECT model, dimension, status FROM embedding_index WHERE id = 1')).rows[0];
    return r ? { model: r.model, dimension: Number(r.dimension), status: r.status, columnDimension: await this.columnDimension() } : null;
  }

  async setIndex(model: string, dimension: number, status: 'ready' | 'reindexing') {
    await this.db.query(
      `INSERT INTO embedding_index (id, model, dimension, status) VALUES (1, $1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET model = $1, dimension = $2, status = $3, updated_at = now()`, [model, dimension, status],
    );
  }

  async resizeColumn(dimension: number) {
    if (!Number.isInteger(dimension) || dimension < 1 || dimension > 2000) throw new Error(`Dimensão inválida: ${dimension}`);
    await this.db.transaction(async (c) => {
      await c.query('DROP INDEX IF EXISTS document_chunk_embedding');
      await c.query(`ALTER TABLE document_chunk ALTER COLUMN embedding TYPE vector(${dimension}) USING NULL`);
      await c.query('UPDATE document_chunk SET embedding_model = NULL, embedding_dim = NULL');
      await c.query('UPDATE document SET embedding_chars = 0');
      await c.query('CREATE INDEX document_chunk_embedding ON document_chunk USING hnsw (embedding vector_cosine_ops)');
    });
  }

  async clearVectorsNotFrom(model: string, dimension: number) {
    const r = await this.db.query(
      `UPDATE document_chunk SET embedding = NULL, embedding_model = NULL, embedding_dim = NULL
       WHERE embedding IS NOT NULL AND (embedding_model IS DISTINCT FROM $1 OR embedding_dim IS DISTINCT FROM $2)`, [model, dimension],
    );
    return r.rowCount ?? 0;
  }

  async pendingChunks(model: string, limit: number, documentIds?: string[]) {
    const r = await this.db.query<{ id: string; document_id: string; content: string }>(
      `SELECT c.id, c.document_id, c.content FROM document_chunk c
       WHERE (c.embedding IS NULL OR c.embedding_model IS DISTINCT FROM $1) AND ($3::bigint[] IS NULL OR c.document_id = ANY($3::bigint[]))
       ORDER BY c.id LIMIT $2`, [model, limit, documentIds ?? null],
    );
    return r.rows.map((x) => ({ id: String(x.id), documentId: String(x.document_id), content: x.content }));
  }

  async saveVectors(rows: { id: string; documentId: string; vector: number[]; chars: number }[], model: string, dimension: number) {
    if (!rows.length) return;
    await this.db.transaction(async (c) => {
      await c.query(
        `UPDATE document_chunk t SET embedding = v.vec::vector, embedding_model = $2, embedding_dim = $3
         FROM jsonb_to_recordset($1::jsonb) AS v(id bigint, vec text) WHERE t.id = v.id`,
        [JSON.stringify(rows.map((r) => ({ id: r.id, vec: toVectorLiteral(r.vector) }))), model, dimension],
      );
      const chars = new Map<string, number>();
      for (const r of rows) chars.set(r.documentId, (chars.get(r.documentId) ?? 0) + r.chars);
      await c.query(
        `UPDATE document d SET embedding_chars = d.embedding_chars + x.chars FROM jsonb_to_recordset($1::jsonb) AS x(id bigint, chars integer) WHERE d.id = x.id`,
        [JSON.stringify([...chars].map(([id, n]) => ({ id, chars: n })))],
      );
    });
  }

  async countPending(model: string) {
    const r = await this.db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM document_chunk WHERE embedding IS NULL OR embedding_model IS DISTINCT FROM $1', [model],
    );
    return Number(r.rows[0].n);
  }
}
