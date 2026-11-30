import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { ModelCallEntry, ModelCallLog } from '../application/ports.js';

@Injectable()
export class PgModelCallLog implements ModelCallLog {
  constructor(private readonly db: Database) {}

  async record(e: ModelCallEntry): Promise<void> {
    await this.db.query(
      `INSERT INTO model_call (task, provider, model, attempt, status, started_at, duration_ms, input_tokens, output_tokens,
                               cache_read_tokens, cache_write_tokens, input_chars, error, context)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [e.task, e.provider, e.model, e.attempt, e.status, e.startedAt, e.durationMs, e.inputTokens ?? null, e.outputTokens ?? null,
        e.cacheReadTokens ?? null, e.cacheWriteTokens ?? null, e.inputChars, e.error, JSON.stringify(e.context)],
    );
  }

  async list(filter: { context?: Record<string, unknown>; limit?: number }) {
    const rows = (await this.db.query<Record<string, unknown>>(
      `SELECT id, task, provider, model, attempt, status, started_at, duration_ms, input_tokens, output_tokens, cache_read_tokens,
              cache_write_tokens, input_chars, error, context
       FROM model_call WHERE ($1::jsonb IS NULL OR context @> $1::jsonb) ORDER BY id DESC LIMIT $2`,
      [filter.context ? JSON.stringify(filter.context) : null, Math.min(filter.limit ?? 200, 1000)],
    )).rows;
    return rows.map((r) => ({
      id: String(r.id), task: String(r.task), provider: String(r.provider), model: String(r.model), attempt: Number(r.attempt),
      status: r.status as ModelCallEntry['status'], startedAt: r.started_at as Date, durationMs: Number(r.duration_ms),
      inputTokens: r.input_tokens as number | null, outputTokens: r.output_tokens as number | null, cacheReadTokens: r.cache_read_tokens as number | null,
      cacheWriteTokens: r.cache_write_tokens as number | null, inputChars: Number(r.input_chars), error: r.error as string | null,
      context: r.context as Record<string, unknown>,
    }));
  }
}
