import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { unzipSync } from 'fflate';
import { Database } from '../../../shared/database/database.js';
import type { WorkbookRef } from '../../../shared/domain/value-source.js';
import { candidateKind, type ClientModelKind, type FactSet, type ValidSuggestion } from '../domain/client-model.js';
import type { ClientModel, ClientModelRepository, ClientWorkbookFiles, CostFactReader, ModelDocument, Suggestion } from '../application/ports.js';
import { readModelRows, writeCells } from './xlsx-cells.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const DOCUMENTS_SQL = `
  SELECT d.id, d.file_id, d.name, f.path, d.member_path, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, d.revision
  FROM document d JOIN file f ON f.id = d.file_id
  WHERE d.opportunity_id = $1 AND coalesce(d.lot, '') = $2 AND d.kind = 'client' AND d.is_current AND d.duplicate_of IS NULL
    AND f.state <> 'removed' AND lower(d.extension) IN ('xlsx', 'xlsm')`;

const document = (r: Row): ModelDocument => {
  const memberPath = str(r.member_path) || null;
  const p = String(r.path);
  return {
    documentId: String(r.id), fileId: String(r.file_id), name: String(r.name), path: p, memberPath,
    deliveryDate: str(r.delivery_date), revision: str(r.revision), kind: candidateKind(memberPath ? `${p}/${memberPath}` : p),
  };
};

const model = (r: Row): ClientModel => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), kind: r.kind as ClientModelKind,
  document: document({ ...r, id: r.document_id }), status: r.status as ClientModel['status'], taskId: str(r.task_id), error: str(r.error), chosenAt: iso(r.chosen_at)!,
});

const MODEL_SQL = `
  SELECT m.*, d.file_id, d.name, f.path, d.member_path, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, d.revision
  FROM client_model m JOIN document d ON d.id = m.document_id JOIN file f ON f.id = d.file_id`;

const suggestion = (r: Row): Suggestion => ({
  id: String(r.id), modelId: String(r.model_id), sheet: String(r.sheet), cell: String(r.cell), rowText: str(r.row_text),
  fact: r.fact as Suggestion['fact'], reason: str(r.reason), status: r.status as Suggestion['status'], decidedAt: iso(r.decided_at),
});

@Injectable()
export class PgClientModelRepository implements ClientModelRepository {
  constructor(private readonly db: Database) {}

  async documents(opportunityId: string, scope: string) {
    return (await this.db.query<Row>(`${DOCUMENTS_SQL} ORDER BY f.path, d.member_path NULLS FIRST`, [opportunityId, scope])).rows.map(document);
  }

  async list(opportunityId: string, scope: string) {
    return (await this.db.query<Row>(`${MODEL_SQL} WHERE m.opportunity_id = $1 AND m.scope = $2 ORDER BY m.kind`, [opportunityId, scope])).rows.map(model);
  }

  async get(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>(`${MODEL_SQL} WHERE m.id = $1`, [id])).rows[0];
    return r ? model(r) : null;
  }

  async choose(opportunityId: string, scope: string, kind: ClientModelKind, documentId: string) {
    // Troca de modelo: as sugestões do anterior não valem para o novo (ON DELETE CASCADE).
    const id = await this.db.transaction(async (c) => {
      await c.query('DELETE FROM client_model WHERE opportunity_id = $1 AND scope = $2 AND kind = $3 AND document_id <> $4', [opportunityId, scope, kind, documentId]);
      const r = (await c.query<Row>(
        `INSERT INTO client_model (opportunity_id, scope, kind, document_id, status) VALUES ($1, $2, $3, $4, 'chosen')
         ON CONFLICT (opportunity_id, scope, kind) DO UPDATE SET chosen_at = client_model.chosen_at RETURNING id`,
        [opportunityId, scope, kind, documentId],
      )).rows[0];
      return String(r.id);
    });
    return (await this.get(id))!;
  }

  async setStatus(id: string, status: ClientModel['status'], extra: { taskId?: string; error?: string | null } = {}) {
    await this.db.query(
      `UPDATE client_model SET status = $2, task_id = coalesce($3, task_id), error = CASE WHEN $4::boolean THEN $5 ELSE error END WHERE id = $1`,
      [id, status, extra.taskId ?? null, extra.error !== undefined, extra.error ?? null],
    );
  }

  async replaceSuggestions(id: string, list: ValidSuggestion[]) {
    return this.db.transaction(async (c) => {
      // Células já decididas pelo orçamentista não recebem nova sugestão.
      const decided = new Set((await c.query<Row>(`SELECT sheet, cell FROM client_model_suggestion WHERE model_id = $1 AND status <> 'suggested'`, [id])).rows.map((r) => `${r.sheet}!${r.cell}`));
      await c.query(`DELETE FROM client_model_suggestion WHERE model_id = $1 AND status = 'suggested'`, [id]);
      const fresh = list.filter((s) => !decided.has(`${s.sheet}!${s.cell}`));
      for (const s of fresh) {
        await c.query(
          `INSERT INTO client_model_suggestion (model_id, sheet, cell, row_text, fact, reason, status) VALUES ($1, $2, $3, $4, $5, $6, 'suggested')`,
          [id, s.sheet, s.cell, s.rowText, JSON.stringify(s.fact), s.reason],
        );
      }
      return fresh.length;
    });
  }

  async suggestions(modelId: string) {
    return (await this.db.query<Row>(
      `SELECT * FROM client_model_suggestion WHERE model_id = $1 ORDER BY sheet, length(regexp_replace(cell, '[A-Z]', '', 'g'))::int, regexp_replace(cell, '[A-Z]', '', 'g')::int, length(cell), cell`, [modelId],
    )).rows.map(suggestion);
  }

  async decide(suggestionId: string, status: 'confirmed' | 'rejected' | 'suggested') {
    if (!/^\d+$/.test(suggestionId)) return null;
    const r = (await this.db.query<Row>(
      `UPDATE client_model_suggestion SET status = $2, decided_at = CASE WHEN $2 = 'suggested' THEN NULL ELSE now() END WHERE id = $1 RETURNING *`, [suggestionId, status],
    )).rows[0];
    return r ? suggestion(r) : null;
  }
}

/** Fatos de uma extração: linhas, grupos de custo (RT e R{n}), atividades (S{n}) e cronograma (CR{n}). */
@Injectable()
export class PgCostFactReader implements CostFactReader {
  constructor(private readonly db: Database) {}

  async set(ref: WorkbookRef, tag: FactSet['tag'], label: string): Promise<FactSet> {
    const id = ref.extractionId;
    const [lines, groups, activities, schedule] = await Promise.all([
      this.db.query<Row>('SELECT number, name FROM extraction_line WHERE extraction_id = $1 ORDER BY number', [id]),
      this.db.query<Row>(`SELECT line, sheet, name, sale, source->>'sale' AS source FROM extraction_cost_group WHERE extraction_id = $1 ORDER BY line NULLS FIRST, sort_order`, [id]),
      this.db.query<Row>('SELECT line, sheet, group_name, name, unit, quantity, sale, source FROM extraction_activity WHERE extraction_id = $1 ORDER BY line, sort_order', [id]),
      this.db.query<Row>('SELECT line, sheet, name, start_month, end_month, source FROM extraction_schedule WHERE extraction_id = $1 ORDER BY line, sort_order', [id]),
    ]);
    return {
      tag, label, file: ref.path ?? ref.fileName, fileId: ref.fileId, revision: ref.revision,
      lines: lines.rows.map((r) => ({ number: Number(r.number), name: String(r.name ?? '') })),
      groups: groups.rows.map((r) => ({ line: num(r.line), sheet: String(r.sheet), name: String(r.name), sale: num(r.sale), source: str(r.source) })),
      activities: activities.rows.map((r) => ({
        line: Number(r.line), sheet: String(r.sheet), group: str(r.group_name), name: String(r.name), unit: str(r.unit), quantity: num(r.quantity), sale: num(r.sale),
        source: (r.source as Record<string, string>) ?? {},
      })),
      schedule: schedule.rows.map((r) => ({
        line: Number(r.line), sheet: String(r.sheet), name: String(r.name), start: num(r.start_month), end: num(r.end_month), source: (r.source as Record<string, string>) ?? {},
      })),
    };
  }
}

/** Modelo original lido da pasta das propostas (somente leitura, também de dentro de um ZIP). */
@Injectable()
export class FsClientWorkbookFiles implements ClientWorkbookFiles {
  constructor(private readonly db: Database) {}

  async read(doc: ModelDocument): Promise<Uint8Array> {
    const r = (await this.db.query<Row>(
      `SELECT rf.path AS root, o.folder, f.path FROM file f JOIN opportunity o ON o.id = f.opportunity_id JOIN root_folder rf ON rf.id = o.root_folder_id WHERE f.id = $1`, [doc.fileId],
    )).rows[0];
    if (!r) throw new Error(`Arquivo ${doc.fileId} não encontrado no inventário`);
    const root = path.resolve(String(r.root));
    const file = path.resolve(root, String(r.folder), ...String(r.path).split('/'));
    if (!file.startsWith(root + path.sep)) throw new Error('Caminho fora da pasta das propostas');
    const buf = await fs.readFile(file, { flag: 'r' });
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
    if (!doc.memberPath) return bytes;
    const member = doc.memberPath;
    const entries = unzipSync(bytes, { filter: (f) => f.name === member });
    if (!entries[member]) throw new Error(`${member} não encontrado em ${doc.path}`);
    return entries[member];
  }

  rows(bytes: Uint8Array) { return readModelRows(bytes, { maxSheets: 12, maxRows: 400, maxCols: 60 }); }

  write(bytes: Uint8Array, cells: { sheet: string; cell: string; value: number }[]) { return writeCells(bytes, cells); }
}
