import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { OpportunityLookup } from '../application/compare-providers.use-case.js';

@Injectable()
export class PgOpportunityLookup implements OpportunityLookup {
  constructor(private readonly db: Database) {}

  async idByFolder(folder: string) {
    const r = await this.db.query<{ id: string }>('SELECT id FROM opportunity WHERE folder = $1 AND removed_at IS NULL ORDER BY id LIMIT 1', [folder]);
    return r.rows[0] ? String(r.rows[0].id) : null;
  }
}
