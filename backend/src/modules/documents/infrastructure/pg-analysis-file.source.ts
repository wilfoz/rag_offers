import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { TransactionContext } from '../../../shared/application/unit-of-work.port.js';
import { sqlOf } from '../../../shared/database/pg-unit-of-work.js';
import { fileInRoot } from '../../../shared/domain/file-paths.js';
import type { AnalysisFile, AnalysisFileSource } from '../application/ports.js';

@Injectable()
export class PgAnalysisFileSource implements AnalysisFileSource {
  constructor(private readonly db: Database) {}

  async get(fileId: string): Promise<AnalysisFile | null> {
    if (!/^\d+$/.test(fileId)) return null;
    const r = (await this.db.query<Record<string, unknown>>(
      `SELECT a.id, a.opportunity_id, o.category, a.path, a.name, a.extension, a.size, a.modified_at, a.hash, a.section,
              to_char(a.delivery_date, 'YYYY-MM-DD') AS delivery_date, a.revision, a.state, f.path AS root_path, o.folder
       FROM file a JOIN opportunity o ON o.id = a.opportunity_id JOIN root_folder f ON f.id = o.root_folder_id WHERE a.id = $1`, [fileId],
    )).rows[0];
    if (!r) return null;
    const absolutePath = fileInRoot(String(r.root_path), String(r.folder), String(r.path));
    if (!absolutePath) return null;
    return {
      id: String(r.id), opportunityId: String(r.opportunity_id), category: String(r.category), path: String(r.path), name: String(r.name),
      extension: String(r.extension), size: Number(r.size), modifiedAt: r.modified_at as Date, hash: (r.hash as string | null) ?? null,
      section: (r.section as string | null) ?? null, deliveryDate: (r.delivery_date as string | null) ?? null, revision: (r.revision as string | null) ?? null,
      state: String(r.state), absolutePath,
    };
  }

  async markAnalyzed(fileId: string, v: { size: number; modifiedAt: Date; hash: string | null }, tx: TransactionContext) {
    await sqlOf(tx).query(
      `UPDATE file SET analysis_status = 'analyzed', analyzed_at = now(), analyzed_size = $2, analyzed_modified_at = $3,
              analyzed_hash = $4, hash = COALESCE(hash, $4), updated_at = now()
       WHERE id = $1 AND analysis_status IN ('pending', 'analyzed')`, [fileId, v.size, v.modifiedAt, v.hash],
    );
  }
}
