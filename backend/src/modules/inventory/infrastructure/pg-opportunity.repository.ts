import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { TransactionContext } from '../../../shared/application/unit-of-work.port.js';
import { sqlOf } from '../../../shared/database/pg-unit-of-work.js';
import type {
  CostStudySelectionRepository, FileRepository, InventoryChange, LocatedFile, OpportunityRecord, OpportunityRepository, SpreadsheetFile,
} from '../application/ports.js';
import { ANALYZE_FILE_TASK } from '../application/task-types.js';
import type { CostStudySelectionInput } from '../domain/cost-study-selection.js';
import type { CostStudySelectionSummary, OpportunityFile } from '../domain/entities.js';
import type { FileAnalysisStatus, FileState } from '../domain/file-path.js';
import type { KnownFile } from '../domain/inventory-diff.js';
import type { OpportunityCategory, ParsedOpportunityFolder } from '../domain/opportunity-folder.js';

const OPPORTUNITY_SQL = `
  SELECT o.id, o.folder, o.category, o.code, o.project_type, o.client, o.project, o.created_at,
         f.id AS root_folder_id, f.path AS root_folder,
         count(a.id) FILTER (WHERE a.state <> 'removed')::int AS files,
         -- Situação e andamento da análise contam só os documentos anexados à proposta (add-proposal-documents).
         count(a.id) FILTER (WHERE a.state <> 'removed' AND p.file_id IS NOT NULL)::int AS attached,
         count(a.id) FILTER (WHERE a.state <> 'removed' AND p.file_id IS NOT NULL
           AND a.analysis_status NOT IN ('out_of_scope', 'cloud_only'))::int AS attached_analyzable,
         count(a.id) FILTER (WHERE a.state <> 'removed' AND p.file_id IS NOT NULL AND a.analyzed_at IS NOT NULL)::int AS analyzed,
         count(a.id) FILTER (WHERE a.state <> 'removed' AND p.file_id IS NOT NULL AND a.analysis_status = 'pending')::int AS pending,
         count(a.id) FILTER (WHERE a.state = 'changed' AND p.file_id IS NOT NULL AND a.analysis_status = 'pending')::int AS changed_pending,
         count(a.id) FILTER (WHERE a.state <> 'removed' AND a.analysis_status = 'out_of_scope')::int AS out_of_scope,
         count(a.id) FILTER (WHERE a.state <> 'removed' AND a.analysis_status = 'cloud_only')::int AS cloud_only,
         max(a.analyzed_at) AS last_analysis_at,
         (SELECT count(*) FROM task t JOIN file x ON x.id = (t.payload->>'fileId')::bigint
           WHERE t.type = '${ANALYZE_FILE_TASK}' AND t.status = 'running' AND x.opportunity_id = o.id)::int AS running,
         (SELECT count(*) FROM task t JOIN file x ON x.id = (t.payload->>'fileId')::bigint
           WHERE t.type = '${ANALYZE_FILE_TASK}' AND t.status IN ('pending', 'running') AND x.opportunity_id = o.id)::int AS queued,
         (SELECT coalesce(json_agg(json_build_object('scope', s.scope, 'role', s.role, 'reidi', s.reidi,
             'fileId', s.file_id::text, 'name', x.name, 'revision', x.revision) ORDER BY s.scope, s.role), '[]')
           FROM cost_study_selection s JOIN file x ON x.id = s.file_id WHERE s.opportunity_id = o.id) AS selections
  FROM opportunity o
  JOIN root_folder f ON f.id = o.root_folder_id
  LEFT JOIN file a ON a.opportunity_id = o.id
  LEFT JOIN proposal_document p ON p.file_id = a.id
  WHERE o.removed_at IS NULL`;

interface OpportunityRow {
  id: string; folder: string; category: OpportunityCategory; code: string | null; project_type: string | null; client: string | null;
  project: string | null; created_at: Date; root_folder_id: string; root_folder: string; files: number; attached: number; attached_analyzable: number;
  analyzed: number; pending: number; changed_pending: number; out_of_scope: number; cloud_only: number; last_analysis_at: Date | null; running: number; queued: number;
  selections: CostStudySelectionSummary[];
}

const toOpportunity = (r: OpportunityRow): OpportunityRecord => ({
  id: r.id, folder: r.folder, category: r.category, code: r.code, projectType: r.project_type, client: r.client, project: r.project,
  createdAt: r.created_at, rootFolderId: r.root_folder_id, rootFolder: r.root_folder, files: r.files, attached: r.attached,
  attachedAnalyzable: r.attached_analyzable, analyzed: r.analyzed, pending: r.pending,
  changedPending: r.changed_pending, outOfScope: r.out_of_scope, cloudOnly: r.cloud_only, lastAnalysisAt: r.last_analysis_at,
  running: r.running, queued: r.queued, selections: r.selections,
});

@Injectable()
export class PgOpportunityRepository implements OpportunityRepository {
  constructor(private readonly db: Database) {}

  async upsert(rootFolderId: string, folder: string, p: ParsedOpportunityFolder) {
    const r = await this.db.query<{ id: string; folder: string; category: OpportunityCategory }>(
      `INSERT INTO opportunity (root_folder_id, folder, category, code, project_type, client, project)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (root_folder_id, folder) DO UPDATE SET category = EXCLUDED.category, code = EXCLUDED.code,
         project_type = EXCLUDED.project_type, client = EXCLUDED.client, project = EXCLUDED.project, removed_at = NULL
       RETURNING id, folder, category`,
      [rootFolderId, folder, p.category, p.code, p.projectType, p.client, p.project],
    );
    return r.rows[0];
  }

  async markRemovedExcept(rootFolderId: string, folders: string[]) {
    return (await this.db.query<{ id: string; folder: string }>(
      `UPDATE opportunity SET removed_at = now()
       WHERE root_folder_id = $1 AND removed_at IS NULL AND NOT (folder = ANY($2::text[])) RETURNING id, folder`,
      [rootFolderId, folders],
    )).rows;
  }

  async list(): Promise<OpportunityRecord[]> {
    return (await this.db.query<OpportunityRow>(`${OPPORTUNITY_SQL} GROUP BY o.id, f.id ORDER BY o.code NULLS LAST, o.folder`)).rows.map(toOpportunity);
  }

  async get(id: string): Promise<OpportunityRecord | null> {
    const r = await this.db.query<OpportunityRow>(`${OPPORTUNITY_SQL} AND o.id = $1 GROUP BY o.id, f.id`, [id]);
    return r.rows[0] ? toOpportunity(r.rows[0]) : null;
  }
}

interface FileRow {
  id: string; opportunity_id: string; path: string; name: string; extension: string; size: string; modified_at: Date; hash: string | null;
  section: string | null; delivery_date: string | null; revision: string | null; state: FileState; analysis_status: FileAnalysisStatus;
  analyzed_at: Date | null; removed_at: Date | null;
}

const toSpreadsheet = (r: FileRow): SpreadsheetFile => ({
  id: r.id, opportunityId: r.opportunity_id, path: r.path, name: r.name, extension: r.extension, size: Number(r.size),
  modifiedAt: r.modified_at, revision: r.revision, state: r.state,
});

@Injectable()
export class PgFileRepository implements FileRepository {
  constructor(private readonly db: Database) {}

  async known(opportunityId: string): Promise<KnownFile[]> {
    return (await this.db.query<FileRow>(
      'SELECT id, path, size, modified_at, hash, state, analysis_status FROM file WHERE opportunity_id = $1', [opportunityId],
    )).rows.map((r) => ({ id: r.id, path: r.path, size: Number(r.size), modifiedAt: r.modified_at, hash: r.hash, state: r.state, analysisStatus: r.analysis_status }));
  }

  async applyInventoryChange(c: InventoryChange, tx: TransactionContext): Promise<{ toAnalyze: string[] }> {
    const toAnalyze: string[] = [];
    for (let i = 0; i < c.added.length; i += 500) {
      const batch = c.added.slice(i, i + 500);
      const r = await sqlOf(tx).query<{ id: string; analysis_status: FileAnalysisStatus }>(
        `INSERT INTO file (opportunity_id, path, name, extension, size, modified_at, section, delivery_date, revision, analysis_status, state)
         SELECT $1::bigint, *, 'new' FROM unnest($2::text[], $3::text[], $4::text[], $5::bigint[], $6::timestamptz[], $7::text[], $8::date[], $9::text[], $10::text[])
         RETURNING id, analysis_status`,
        [c.opportunityId, batch.map((a) => a.path), batch.map((a) => a.info.name), batch.map((a) => a.info.extension), batch.map((a) => a.size),
          batch.map((a) => a.modifiedAt), batch.map((a) => a.info.section), batch.map((a) => a.info.deliveryDate), batch.map((a) => a.info.revision),
          batch.map((a) => a.analysisStatus)],
      );
      // Arquivo novo ainda não está anexado à proposta: fica a analisar, sem entrar na fila (add-proposal-documents).
      await sqlOf(tx).query(
        `INSERT INTO file_event (inventory_id, file_id, state, queued)
         SELECT $1, a.id, 'new', false FROM file a WHERE a.id = ANY($2::bigint[])`,
        [c.inventoryId, r.rows.map((x) => x.id)],
      );
    }
    if (c.unchangedIds.length) {
      await sqlOf(tx).query(`UPDATE file SET state = 'unchanged' WHERE id = ANY($1::bigint[]) AND state <> 'unchanged'`, [c.unchangedIds]);
    }
    for (const x of c.confirmed) {
      await sqlOf(tx).query(
        `UPDATE file SET state = 'unchanged', modified_at = $2, hash = $3, removed_at = NULL, updated_at = now() WHERE id = $1`,
        [x.id, x.modifiedAt, x.hash],
      );
    }
    for (const { known, seen, hash } of c.changed) {
      const r = await sqlOf(tx).query<{ analysis_status: FileAnalysisStatus; attached: boolean }>(
        `UPDATE file SET state = 'changed', size = $2, modified_at = $3, hash = $4, removed_at = NULL,
           analysis_status = CASE WHEN analysis_status = 'analyzed' THEN 'pending' ELSE analysis_status END, updated_at = now()
         WHERE id = $1 RETURNING analysis_status, EXISTS (SELECT 1 FROM proposal_document p WHERE p.file_id = file.id) AS attached`,
        [known.id, seen.size, seen.modifiedAt, hash],
      );
      // Só o anexado à proposta volta para a fila; os demais ficam a analisar se forem anexados.
      const queued = r.rows[0].analysis_status === 'pending' && r.rows[0].attached;
      if (queued) toAnalyze.push(known.id);
      await sqlOf(tx).query(
        `INSERT INTO file_event (inventory_id, file_id, state, size_before, modified_before, queued) VALUES ($1, $2, 'changed', $3, $4, $5)`,
        [c.inventoryId, known.id, known.size, known.modifiedAt, queued],
      );
    }
    if (c.removedIds.length) {
      await sqlOf(tx).query(`UPDATE file SET state = 'removed', removed_at = now(), updated_at = now() WHERE id = ANY($1::bigint[])`, [c.removedIds]);
      await sqlOf(tx).query(
        `INSERT INTO file_event (inventory_id, file_id, state) SELECT $1, id, 'removed' FROM unnest($2::bigint[]) AS id`,
        [c.inventoryId, c.removedIds],
      );
    }
    return { toAnalyze };
  }

  async countByAnalysisStatus(rootFolderId: string): Promise<Record<FileAnalysisStatus, number>> {
    const rows = (await this.db.query<{ analysis_status: FileAnalysisStatus; n: string }>(
      `SELECT a.analysis_status, count(*) AS n FROM file a JOIN opportunity o ON o.id = a.opportunity_id
       WHERE o.root_folder_id = $1 AND a.state <> 'removed' GROUP BY a.analysis_status`, [rootFolderId],
    )).rows;
    const count = (s: FileAnalysisStatus) => Number(rows.find((r) => r.analysis_status === s)?.n ?? 0);
    return { pending: count('pending'), analyzed: count('analyzed'), out_of_scope: count('out_of_scope'), cloud_only: count('cloud_only') };
  }

  async list(opportunityId: string, includeRemoved: boolean): Promise<OpportunityFile[]> {
    return (await this.db.query<FileRow>(
      `SELECT id, path, name, extension, size, modified_at, section, delivery_date::text, revision, state, analysis_status, analyzed_at, removed_at
       FROM file WHERE opportunity_id = $1 ${includeRemoved ? '' : "AND state <> 'removed'"}
       ORDER BY section NULLS FIRST, path`, [opportunityId],
    )).rows.map((r) => ({
      id: r.id, path: r.path, name: r.name, extension: r.extension, size: Number(r.size), modifiedAt: r.modified_at, section: r.section,
      deliveryDate: r.delivery_date, revision: r.revision, state: r.state, analysisStatus: r.analysis_status, analyzedAt: r.analyzed_at, removedAt: r.removed_at,
    }));
  }

  async spreadsheets(opportunityIds: string[]): Promise<SpreadsheetFile[]> {
    if (!opportunityIds.length) return [];
    return (await this.db.query<FileRow>(
      `SELECT id, opportunity_id, path, name, extension, size, modified_at, revision, state FROM file
       WHERE opportunity_id = ANY($1::bigint[]) AND state <> 'removed' AND extension IN ('xlsm', 'xlsx', 'xls')`, [opportunityIds],
    )).rows.map(toSpreadsheet);
  }

  async byIds(ids: string[]): Promise<SpreadsheetFile[]> {
    const valid = ids.filter((i) => /^\d+$/.test(i));
    if (!valid.length) return [];
    return (await this.db.query<FileRow>(
      `SELECT id, opportunity_id, path, name, extension, size, modified_at, revision, state FROM file WHERE id = ANY($1::bigint[])`, [valid],
    )).rows.map(toSpreadsheet);
  }

  async paths(opportunityIds: string[]) {
    if (!opportunityIds.length) return [];
    return (await this.db.query<{ opportunity_id: string; path: string }>(
      `SELECT opportunity_id, path FROM file WHERE opportunity_id = ANY($1::bigint[]) AND state <> 'removed'`, [opportunityIds],
    )).rows.map((r) => ({ opportunityId: r.opportunity_id, path: r.path }));
  }

  async locate(fileId: string): Promise<LocatedFile | null> {
    const r = (await this.db.query<FileRow & { root_path: string; folder: string }>(
      `SELECT a.id, a.path, a.name, a.extension, a.state, a.size, a.modified_at, a.hash, f.path AS root_path, o.folder
       FROM file a JOIN opportunity o ON o.id = a.opportunity_id JOIN root_folder f ON f.id = o.root_folder_id WHERE a.id = $1`, [fileId],
    )).rows[0];
    return r ? {
      id: r.id, rootPath: r.root_path, folder: r.folder, path: r.path, name: r.name, extension: r.extension, state: r.state,
      size: Number(r.size), modifiedAt: r.modified_at, hash: r.hash,
    } : null;
  }
}

@Injectable()
export class PgCostStudySelectionRepository implements CostStudySelectionRepository {
  constructor(private readonly db: Database) {}

  async replace(opportunityId: string, input: CostStudySelectionInput): Promise<void> {
    await this.db.transaction(async (c) => {
      await c.query('DELETE FROM cost_study_selection WHERE opportunity_id = $1 AND scope = $2', [opportunityId, input.scope]);
      // A vigente substitui a planilha-modelo escolhida para o mesmo escopo (add-proposal-documents).
      await c.query('DELETE FROM cost_study_template WHERE opportunity_id = $1 AND scope = $2', [opportunityId, input.scope]);
      await c.query(
        `INSERT INTO cost_study_selection (opportunity_id, scope, file_id, role, reidi) VALUES ($1, $2, $3, 'current', $4)`,
        [opportunityId, input.scope, input.current.fileId, input.current.reidi],
      );
      if (input.variant) {
        await c.query(
          `INSERT INTO cost_study_selection (opportunity_id, scope, file_id, role, reidi) VALUES ($1, $2, $3, 'variant', $4)`,
          [opportunityId, input.scope, input.variant.fileId, input.variant.reidi],
        );
      }
    });
  }

  async list(opportunityId: string): Promise<CostStudySelectionSummary[]> {
    return (await this.db.query<CostStudySelectionSummary>(
      `SELECT s.scope, s.role, s.reidi, s.file_id::text AS "fileId", x.name, x.revision FROM cost_study_selection s JOIN file x ON x.id = s.file_id
       WHERE s.opportunity_id = $1 ORDER BY s.scope, s.role`, [opportunityId],
    )).rows;
  }
}
