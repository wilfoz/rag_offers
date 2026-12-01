import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { DocumentField } from '../domain/page-fields.js';
import type { FieldRunRecord, ProjectFieldRepository } from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v));

const run = (r: Row): FieldRunRecord => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), taskId: str(r.task_id), status: r.status as FieldRunRecord['status'],
  fields: Number(r.fields), found: Number(r.found), rejected: Number(r.rejected), createdAt: iso(r.created_at)!, finishedAt: iso(r.finished_at), error: str(r.error),
});

@Injectable()
export class PgProjectFieldRepository implements ProjectFieldRepository {
  constructor(private readonly db: Database) {}

  async latestRun(opportunityId: string, scope: string) {
    const r = (await this.db.query<Row>('SELECT * FROM project_field_run WHERE opportunity_id = $1 AND scope = $2 ORDER BY created_at DESC, id DESC LIMIT 1', [opportunityId, scope])).rows[0];
    return r ? run(r) : null;
  }

  async lastCompletedRun(opportunityId: string, scope: string) {
    const r = (await this.db.query<Row>(
      `SELECT * FROM project_field_run WHERE opportunity_id = $1 AND scope = $2 AND status = 'completed' ORDER BY created_at DESC, id DESC LIMIT 1`, [opportunityId, scope],
    )).rows[0];
    return r ? run(r) : null;
  }

  async run(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT * FROM project_field_run WHERE id = $1', [id])).rows[0];
    return r ? run(r) : null;
  }

  async fields(runId: string): Promise<DocumentField[]> {
    return (await this.db.query<Row>(
      `SELECT pf.*, d.name AS document_name, d.member_path, d.revision, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, f.id AS file_id, f.path
       FROM project_field pf LEFT JOIN document d ON d.id = pf.document_id LEFT JOIN file f ON f.id = d.file_id
       WHERE pf.run_id = $1 ORDER BY pf.key`, [runId],
    )).rows.map((r) => ({
      key: String(r.key), found: !!r.found, value: str(r.value), reason: str(r.reason), documentId: str(r.document_id), documentName: str(r.document_name),
      fileId: str(r.file_id), path: str(r.path), memberPath: str(r.member_path), locator: str(r.locator), quote: str(r.quote), revision: str(r.revision), deliveryDate: str(r.delivery_date),
    }));
  }

  async createRun(opportunityId: string, scope: string) {
    return String((await this.db.query<Row>(`INSERT INTO project_field_run (opportunity_id, scope, status) VALUES ($1, $2, 'queued') RETURNING id`, [opportunityId, scope])).rows[0].id);
  }

  async setTask(runId: string, taskId: string) {
    await this.db.query('UPDATE project_field_run SET task_id = $2 WHERE id = $1', [runId, taskId]);
  }

  async start(runId: string) {
    await this.db.query(`UPDATE project_field_run SET status = 'running', started_at = now(), error = NULL WHERE id = $1`, [runId]);
    await this.db.query('DELETE FROM project_field WHERE run_id = $1', [runId]);
  }

  async saveField(runId: string, f: Parameters<ProjectFieldRepository['saveField']>[1]) {
    await this.db.query(
      `INSERT INTO project_field (run_id, key, found, value, reason, document_id, chunk_id, locator, quote) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (run_id, key) DO UPDATE SET found = EXCLUDED.found, value = EXCLUDED.value, reason = EXCLUDED.reason, document_id = EXCLUDED.document_id,
         chunk_id = EXCLUDED.chunk_id, locator = EXCLUDED.locator, quote = EXCLUDED.quote`,
      [runId, f.key, f.found, f.value, f.reason, f.documentId, f.chunkId, f.locator, f.quote],
    );
  }

  async finish(runId: string, c: { fields: number; found: number; rejected: number }) {
    await this.db.query(`UPDATE project_field_run SET status = 'completed', finished_at = now(), fields = $2, found = $3, rejected = $4 WHERE id = $1`, [runId, c.fields, c.found, c.rejected]);
  }

  async fail(runId: string, error: string) {
    await this.db.query(`UPDATE project_field_run SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [runId, error.slice(0, 2000)]);
  }
}
