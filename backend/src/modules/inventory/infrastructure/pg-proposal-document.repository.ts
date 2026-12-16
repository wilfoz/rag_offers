import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { TransactionContext } from '../../../shared/application/unit-of-work.port.js';
import { sqlOf } from '../../../shared/database/pg-unit-of-work.js';
import type {
  AnalyzedElsewhere, AttachmentRecord, CostTemplateChoice, CostTemplateRepository, ProposalDocumentRepository,
} from '../application/ports.js';
import type { FileAnalysisStatus, FileState } from '../domain/file-path.js';
import type { TaskState } from '../domain/proposal-document.js';

interface RecordRow {
  id: string; path: string; name: string; extension: string; section: string | null; revision: string | null; delivery_date: string | null;
  size: string; hash: string | null; analyzed_hash: string | null; state: FileState; analysis_status: FileAnalysisStatus; analyzed_at: Date | null;
  attached_at: Date | null; origin: 'user' | 'migration' | null;
  task_status: TaskState | null; task_error: string | null; task_finished_at: Date | null;
  text_status: string | null; status_detail: string | null; same_content_path: string | null;
}

/**
 * Arquivos da oportunidade com o anexo, a última tarefa de análise e o documento do próprio arquivo. O caminho de mesmo
 * conteúdo vem do documento oficial (duplicate_of) ou do registrado pela análise ("mesmo conteúdo do documento N").
 */
const RECORDS_SQL = `
  SELECT a.id, a.path, a.name, a.extension, a.section, a.revision, a.delivery_date::text, a.size, a.hash, a.analyzed_hash,
         a.state, a.analysis_status, a.analyzed_at, p.attached_at, p.origin,
         t.status AS task_status, t.error AS task_error, t.finished_at AS task_finished_at,
         d.text_status, d.status_detail, sc.path AS same_content_path
  FROM file a
  LEFT JOIN proposal_document p ON p.file_id = a.id AND p.opportunity_id = a.opportunity_id
  LEFT JOIN LATERAL (
    SELECT status, error, finished_at FROM task WHERE key = 'analysis:file:' || a.id ORDER BY id DESC LIMIT 1
  ) t ON true
  LEFT JOIN document d ON d.file_id = a.id AND d.member_path = ''
  LEFT JOIN LATERAL (
    SELECT f2.path || CASE WHEN o.member_path <> '' THEN ' › ' || o.member_path ELSE '' END AS path
    FROM document o JOIN file f2 ON f2.id = o.file_id
    WHERE f2.id <> a.id AND o.id = coalesce(d.duplicate_of,
      CASE WHEN d.status_detail ~ '^mesmo conteúdo do documento \\d+$' THEN substring(d.status_detail FROM '(\\d+)$')::bigint END)
  ) sc ON true
  WHERE a.opportunity_id = $1`;

@Injectable()
export class PgProposalDocumentRepository implements ProposalDocumentRepository {
  constructor(private readonly db: Database) {}

  async records(opportunityId: string, options: { fileIds?: string[]; attachedOnly?: boolean } = {}): Promise<AttachmentRecord[]> {
    const params: unknown[] = [opportunityId];
    let where = '';
    if (options.fileIds) { params.push(options.fileIds); where += ' AND a.id = ANY($2::bigint[])'; }
    // Removido da pasta só aparece se estava anexado (ou se foi pedido pelo id, para recusar o anexo).
    else where += ` AND (a.state <> 'removed' OR p.file_id IS NOT NULL)`;
    if (options.attachedOnly) where += ' AND p.file_id IS NOT NULL';
    const rows = (await this.db.query<RecordRow>(`${RECORDS_SQL}${where} ORDER BY a.section NULLS FIRST, a.path`, params)).rows;
    return rows.map((r) => ({
      fileId: r.id, path: r.path, name: r.name, extension: r.extension, section: r.section, revision: r.revision, deliveryDate: r.delivery_date,
      size: Number(r.size), hash: r.hash, analyzedHash: r.analyzed_hash, state: r.state, analysisStatus: r.analysis_status, analyzedAt: r.analyzed_at,
      attachedAt: r.attached_at, origin: r.origin,
      task: r.task_status ? { status: r.task_status, error: r.task_error, finishedAt: r.task_finished_at } : null,
      document: r.text_status ? { textStatus: r.text_status, statusDetail: r.status_detail, sameContentPath: r.same_content_path } : null,
    }));
  }

  async owners(fileIds: string[]): Promise<Map<string, string>> {
    const r = await this.db.query<{ id: string; opportunity_id: string }>('SELECT id, opportunity_id FROM file WHERE id = ANY($1::bigint[])', [fileIds]);
    return new Map(r.rows.map((x) => [String(x.id), String(x.opportunity_id)]));
  }

  async sameContent(opportunityId: string, hash: string, exceptFileId: string): Promise<string | null> {
    // A mesma condição da análise (conteúdo já indexado na oportunidade): com ela, a análise não extrai de novo.
    const r = await this.db.query<{ path: string }>(
      `SELECT f.path || CASE WHEN d.member_path <> '' THEN ' › ' || d.member_path ELSE '' END AS path
       FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND d.hash = $2 AND d.file_id <> $3 AND d.chunk_count > 0 AND f.state <> 'removed'
       ORDER BY d.id LIMIT 1`, [opportunityId, hash, exceptFileId],
    );
    return r.rows[0]?.path ?? null;
  }

  async analyzedElsewhere(opportunityId: string, hashes: string[]): Promise<AnalyzedElsewhere[]> {
    if (!hashes.length) return [];
    const r = await this.db.query<{ hash: string; opportunity_id: string; folder: string }>(
      `SELECT DISTINCT d.hash, o.id AS opportunity_id, o.folder
       FROM document d JOIN opportunity o ON o.id = d.opportunity_id JOIN root_folder rf ON rf.id = o.root_folder_id
       WHERE d.hash = ANY($2::text[]) AND d.opportunity_id <> $1 AND d.chunk_count > 0
         AND o.removed_at IS NULL AND rf.removed_at IS NULL
       ORDER BY o.folder`, [opportunityId, hashes],
    );
    return r.rows.map((x) => ({ hash: x.hash, opportunityId: String(x.opportunity_id), folder: x.folder }));
  }

  async saveHash(fileId: string, hash: string): Promise<void> {
    await this.db.query('UPDATE file SET hash = $2 WHERE id = $1 AND hash IS NULL', [fileId, hash]);
  }

  async attach(opportunityId: string, fileIds: string[], tx: TransactionContext): Promise<string[]> {
    if (!fileIds.length) return [];
    const r = await sqlOf(tx).query<{ file_id: string }>(
      `INSERT INTO proposal_document (opportunity_id, file_id) SELECT $1, unnest($2::bigint[])
       ON CONFLICT DO NOTHING RETURNING file_id`, [opportunityId, fileIds],
    );
    return r.rows.map((x) => String(x.file_id));
  }

  async detach(opportunityId: string, fileId: string, tx: TransactionContext): Promise<boolean> {
    const r = await sqlOf(tx).query('DELETE FROM proposal_document WHERE opportunity_id = $1 AND file_id = $2', [opportunityId, fileId]);
    return (r.rowCount ?? 0) > 0;
  }
}

@Injectable()
export class PgCostTemplateRepository implements CostTemplateRepository {
  constructor(private readonly db: Database) {}

  async list(opportunityId: string): Promise<CostTemplateChoice[]> {
    return (await this.db.query<CostTemplateChoice>(
      `SELECT scope, file_name AS "fileName", selected_at AS "selectedAt" FROM cost_study_template WHERE opportunity_id = $1 ORDER BY scope`,
      [opportunityId],
    )).rows;
  }

  async save(opportunityId: string, scope: string, fileName: string): Promise<void> {
    await this.db.query(
      `INSERT INTO cost_study_template (opportunity_id, scope, file_name) VALUES ($1, $2, $3)
       ON CONFLICT (opportunity_id, scope) DO UPDATE SET file_name = EXCLUDED.file_name, selected_at = now()`,
      [opportunityId, scope, fileName],
    );
  }

  async remove(opportunityId: string, scope: string): Promise<boolean> {
    const r = await this.db.query('DELETE FROM cost_study_template WHERE opportunity_id = $1 AND scope = $2', [opportunityId, scope]);
    return (r.rowCount ?? 0) > 0;
  }
}
