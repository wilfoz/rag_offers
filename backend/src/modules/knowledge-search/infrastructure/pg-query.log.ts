import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { QueryLog, QueryRecord } from '../application/ports.js';

const toRecord = (r: Record<string, unknown>): QueryRecord => ({
  id: String(r.id), question: String(r.question), filters: r.filters as QueryRecord['filters'], found: !!r.found, answer: String(r.answer),
  citations: r.citations as QueryRecord['citations'], rejected: Number(r.rejected), passages: Number(r.passages),
  translation: (r.translation as string | null) ?? null, error: (r.error as string | null) ?? null, createdAt: r.created_at as Date,
});

@Injectable()
export class PgQueryLog implements QueryLog {
  constructor(private readonly db: Database) {}

  async save(q: Omit<QueryRecord, 'id' | 'createdAt' | 'translation'>) {
    const r = await this.db.query<{ id: string }>(
      `INSERT INTO knowledge_query (question, filters, found, answer, citations, rejected, passages, error) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [q.question, JSON.stringify(q.filters), q.found, q.answer, JSON.stringify(q.citations), q.rejected, q.passages, q.error],
    );
    return String(r.rows[0].id);
  }

  async get(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Record<string, unknown>>('SELECT * FROM knowledge_query WHERE id = $1', [id])).rows[0];
    return r ? toRecord(r) : null;
  }

  async saveTranslation(id: string, text: string) {
    await this.db.query('UPDATE knowledge_query SET translation = $2 WHERE id = $1', [id, text]);
  }

  async recent(limit: number) {
    return (await this.db.query<Record<string, unknown>>('SELECT * FROM knowledge_query ORDER BY id DESC LIMIT $1', [limit])).rows.map(toRecord);
  }
}
