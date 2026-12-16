import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../../config/app-config.js';
import type { TransactionContext } from '../../application/unit-of-work.port.js';
import { Database, type SqlExecutor } from '../../database/database.js';
import { sqlOf } from '../../database/pg-unit-of-work.js';
import { NEW_TASK_CHANNEL, type EnqueueOptions, type TaskQueue } from '../application/task-queue.port.js';
import { retryDelaySeconds, type Task, type TaskStatus } from '../domain/task.js';

interface TaskRow {
  id: string; type: string; payload: Record<string, unknown>; key: string | null; status: TaskStatus; attempts: number;
  max_attempts: number; available_at: Date; started_at: Date | null; finished_at: Date | null; result: unknown; error: string | null; created_at: Date;
}

const toTask = <P>(r: TaskRow): Task<P> => ({
  id: r.id, type: r.type, payload: r.payload as P, key: r.key, status: r.status, attempts: r.attempts, maxAttempts: r.max_attempts,
  availableAt: r.available_at, startedAt: r.started_at, finishedAt: r.finished_at, result: r.result, error: r.error, createdAt: r.created_at,
});

/** Fila guardada no próprio PostgreSQL (FOR UPDATE SKIP LOCKED). */
@Injectable()
export class PgTaskQueue implements TaskQueue {
  constructor(
    private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: Pick<AppConfig, 'queueLockTimeoutMin'>,
  ) {}

  async enqueue<P extends object>(type: string, payload: P, options: EnqueueOptions = {}, tx?: TransactionContext) {
    const ex: SqlExecutor = tx ? sqlOf(tx) : this.db;
    const ins = await ex.query<TaskRow>(
      `INSERT INTO task (type, payload, key, max_attempts) VALUES ($1, $2, $3, $4)
       ON CONFLICT (key) WHERE key IS NOT NULL AND status IN ('pending', 'running') DO NOTHING
       RETURNING *`,
      [type, JSON.stringify(payload), options.key ?? null, options.maxAttempts ?? 3],
    );
    if (ins.rows[0]) {
      await ex.query('SELECT pg_notify($1, $2)', [NEW_TASK_CHANNEL, type]);
      return { task: toTask<P>(ins.rows[0]), created: true };
    }
    const active = await ex.query<TaskRow>(`SELECT * FROM task WHERE key = $1 AND status IN ('pending', 'running')`, [options.key]);
    return { task: toTask<P>(active.rows[0]), created: false };
  }

  async enqueueMany(type: string, items: { payload: object; key: string }[], tx?: TransactionContext): Promise<number> {
    const ex: SqlExecutor = tx ? sqlOf(tx) : this.db;
    if (!items.length) return 0;
    const r = await ex.query(
      `INSERT INTO task (type, payload, key)
       SELECT $1, p::jsonb, k FROM unnest($2::text[], $3::text[]) AS t(p, k)
       ON CONFLICT (key) WHERE key IS NOT NULL AND status IN ('pending', 'running') DO NOTHING`,
      [type, items.map((i) => JSON.stringify(i.payload)), items.map((i) => i.key)],
    );
    const n = r.rowCount ?? 0;
    if (n) await ex.query('SELECT pg_notify($1, $2)', [NEW_TASK_CHANNEL, type]);
    return n;
  }

  async claim(types: string[]): Promise<Task | null> {
    if (!types.length) return null;
    const r = await this.db.query<TaskRow>(
      `UPDATE task SET status = 'running', attempts = attempts + 1, started_at = now(),
              locked_until = now() + make_interval(mins => $2::int), error = NULL
       WHERE id = (
         SELECT id FROM task
         WHERE type = ANY($1::text[]) AND available_at <= now()
           AND (status = 'pending' OR (status = 'running' AND locked_until < now()))
         ORDER BY available_at, id
         FOR UPDATE SKIP LOCKED
         LIMIT 1)
       RETURNING *`,
      [types, this.config.queueLockTimeoutMin],
    );
    return r.rows[0] ? toTask(r.rows[0]) : null;
  }

  async complete(id: string, result: unknown): Promise<void> {
    await this.db.query(
      `UPDATE task SET status = 'completed', finished_at = now(), locked_until = NULL, result = $2 WHERE id = $1`,
      [id, JSON.stringify(result ?? null)],
    );
  }

  async fail(t: Pick<Task, 'id' | 'attempts' | 'maxAttempts'>, error: string): Promise<TaskStatus> {
    const final = t.attempts >= t.maxAttempts;
    const status: TaskStatus = final ? 'failed' : 'pending';
    await this.db.query(
      `UPDATE task SET status = $2, error = $3, locked_until = NULL,
              finished_at = CASE WHEN $2 = 'failed' THEN now() END,
              available_at = now() + make_interval(secs => $4::int)
       WHERE id = $1`,
      [t.id, status, error, final ? 0 : retryDelaySeconds(t.attempts)],
    );
    return status;
  }

  async cancelPending(keys: string[], tx?: TransactionContext): Promise<number> {
    const ex: SqlExecutor = tx ? sqlOf(tx) : this.db;
    if (!keys.length) return 0;
    const r = await ex.query(
      `UPDATE task SET status = 'cancelled', finished_at = now() WHERE key = ANY($1::text[]) AND status = 'pending'`, [keys],
    );
    return r.rowCount ?? 0;
  }

  async get(id: string): Promise<Task | null> {
    if (!/^\d+$/.test(id)) return null;
    const r = await this.db.query<TaskRow>('SELECT * FROM task WHERE id = $1', [id]);
    return r.rows[0] ? toTask(r.rows[0]) : null;
  }

  async lastByKey(key: string): Promise<Task | null> {
    const r = await this.db.query<TaskRow>('SELECT * FROM task WHERE key = $1 ORDER BY id DESC LIMIT 1', [key]);
    return r.rows[0] ? toTask(r.rows[0]) : null;
  }
}
