import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { InventoryCounts, InventoryRepository, RootFolderOverview, RootFolderRepository } from '../application/ports.js';
import type { InventoryRun, RootFolder } from '../domain/entities.js';

interface RootFolderRow { id: string; path: string; name: string; read_only: boolean; registered_at: Date }
export interface InventoryRow {
  id: string; root_folder_id: string; task_id: string | null; status: InventoryRun['status']; started_at: Date; finished_at: Date | null;
  opportunities: number; files: number; added: number; changed: number; unchanged: number; removed: number; out_of_scope: number;
  cloud_only: number; queued: number; errors: InventoryRun['errors']; error: string | null;
}

const toRootFolder = (r: RootFolderRow): RootFolder => ({ id: r.id, path: r.path, name: r.name, readOnly: r.read_only, registeredAt: r.registered_at });
export const toInventory = (r: InventoryRow): InventoryRun => ({
  id: String(r.id), rootFolderId: String(r.root_folder_id), taskId: r.task_id == null ? null : String(r.task_id), status: r.status,
  startedAt: new Date(r.started_at), finishedAt: r.finished_at ? new Date(r.finished_at) : null, opportunities: r.opportunities, files: r.files,
  added: r.added, changed: r.changed, unchanged: r.unchanged, removed: r.removed, outOfScope: r.out_of_scope, cloudOnly: r.cloud_only,
  queued: r.queued, errors: r.errors, error: r.error,
});

@Injectable()
export class PgRootFolderRepository implements RootFolderRepository {
  constructor(private readonly db: Database) {}

  async insertIfAbsent(input: { path: string; name: string; readOnly: boolean }) {
    const ins = await this.db.query<RootFolderRow>(
      `INSERT INTO root_folder (path, name, read_only) VALUES ($1, $2, $3) ON CONFLICT (path) DO NOTHING RETURNING *`,
      [input.path, input.name, input.readOnly],
    );
    const row = ins.rows[0] ?? (await this.db.query<RootFolderRow>('SELECT * FROM root_folder WHERE path = $1', [input.path])).rows[0];
    return { rootFolder: toRootFolder(row), created: !!ins.rows[0] };
  }

  async get(id: string): Promise<RootFolder | null> {
    const r = await this.db.query<RootFolderRow>('SELECT * FROM root_folder WHERE id = $1', [id]);
    return r.rows[0] ? toRootFolder(r.rows[0]) : null;
  }

  async list(): Promise<RootFolderOverview[]> {
    const r = await this.db.query<RootFolderRow & { last_inventory: InventoryRow | null; opportunities: number }>(
      `SELECT f.*,
         (SELECT row_to_json(i) FROM inventory i WHERE i.root_folder_id = f.id AND i.status = 'completed' ORDER BY i.id DESC LIMIT 1) AS last_inventory,
         (SELECT count(*) FROM opportunity o WHERE o.root_folder_id = f.id AND o.removed_at IS NULL)::int AS opportunities
       FROM root_folder f ORDER BY f.id`,
    );
    return r.rows.map((x) => ({ ...toRootFolder(x), opportunities: x.opportunities, lastInventory: x.last_inventory ? toInventory(x.last_inventory) : null }));
  }

  async paths(): Promise<string[]> {
    return (await this.db.query<{ path: string }>('SELECT path FROM root_folder')).rows.map((r) => r.path);
  }
}

@Injectable()
export class PgInventoryRepository implements InventoryRepository {
  constructor(private readonly db: Database) {}

  async start(rootFolderId: string, taskId: string | null): Promise<string> {
    return (await this.db.query<{ id: string }>('INSERT INTO inventory (root_folder_id, task_id) VALUES ($1, $2) RETURNING id', [rootFolderId, taskId])).rows[0].id;
  }

  async complete(id: string, c: InventoryCounts): Promise<void> {
    await this.db.query(
      `UPDATE inventory SET status = 'completed', finished_at = now(), opportunities = $2, files = $3, added = $4, changed = $5,
         unchanged = $6, removed = $7, out_of_scope = $8, cloud_only = $9, queued = $10, errors = $11 WHERE id = $1`,
      [id, c.opportunities, c.files, c.added, c.changed, c.unchanged, c.removed, c.outOfScope, c.cloudOnly, c.queued, JSON.stringify(c.errors)],
    );
  }

  async fail(id: string, error: string): Promise<void> {
    await this.db.query(`UPDATE inventory SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [id, error]);
  }

  async history(rootFolderId: string): Promise<InventoryRun[]> {
    return (await this.db.query<InventoryRow>('SELECT * FROM inventory WHERE root_folder_id = $1 ORDER BY id DESC LIMIT 50', [rootFolderId])).rows.map(toInventory);
  }
}
