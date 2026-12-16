import type { WorkbookRef } from '../domain/value-source.js';
import type { SqlExecutor } from './database.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Extração concluída da planilha de custo vigente do escopo (indicada pelo orçamentista). */
export async function currentWorkbook(db: SqlExecutor, opportunityId: string, scope: string): Promise<WorkbookRef | null> {
  const r = (await db.query<Row>(
    `SELECT e.id, e.file_id, e.file_name, coalesce(f.path, e.file_path) AS path, f.revision, e.finished_at
     FROM cost_study_selection s JOIN extraction e ON e.file_id = s.file_id LEFT JOIN file f ON f.id = e.file_id
     WHERE s.opportunity_id = $1 AND s.scope = $2 AND s.role = 'current' AND e.source = 'workbook' AND e.status = 'completed'
     ORDER BY e.finished_at DESC LIMIT 1`, [opportunityId, scope],
  )).rows[0];
  return r ? {
    extractionId: String(r.id), fileId: str(r.file_id), fileName: String(r.file_name), path: str(r.path), revision: str(r.revision),
    extractedAt: r.finished_at instanceof Date ? r.finished_at.toISOString() : str(r.finished_at),
  } : null;
}
