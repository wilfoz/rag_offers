import { Injectable } from '@nestjs/common';
import type { ExtractedValue, WorkbookExtraction } from '@rag-ofertas/spreadsheets';
import { Database, insertRows, type SqlExecutor } from '../../../shared/database/database.js';
import type {
  ExtractionFinding, ExtractionHistoryEntry, ExtractionRecord, ExtractionRepository, ExtractionVersion, InitialLoadEntry, StartExtraction,
} from '../application/ports.js';
import type { ExtractionSummary } from '../domain/extraction-summary.js';

const num = (v: ExtractedValue | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: ExtractedValue | undefined): string | null => (typeof v === 'string' ? v : null);
const orNull = (o: Record<string, unknown> | undefined) => (o && Object.keys(o).length ? o : null);
const VERSION_SQL = 'file_id = $1 AND file_modified_at = $2 AND file_size = $3 AND map_version = $4';
const versionParams = (v: ExtractionVersion) => [v.fileId, v.fileModifiedAt, v.fileSize, v.mapVersion];

interface ExtractionRow {
  id: string; status: ExtractionRecord['status']; file_id: string; file_name: string; file_path: string | null; file_size: string;
  file_modified_at: Date; map_version: string; started_at: Date; finished_at: Date | null; duration_ms: number | null; error: string | null;
  calc_mode: string | null; sheet_count: number | null; summary: ExtractionSummary | null;
}

@Injectable()
export class PgExtractionRepository implements ExtractionRepository {
  constructor(private readonly db: Database) {}

  async findCompleted(v: ExtractionVersion): Promise<string | null> {
    const r = await this.db.query<{ id: string }>(`SELECT id FROM extraction WHERE source = 'workbook' AND status = 'completed' AND ${VERSION_SQL}`, versionParams(v));
    return r.rows[0]?.id ?? null;
  }

  async failInterrupted(taskId: string): Promise<void> {
    await this.db.query(`UPDATE extraction SET status = 'failed', error = 'Extração interrompida', finished_at = now() WHERE task_id = $1 AND status = 'running'`, [taskId]);
  }

  async start(i: StartExtraction): Promise<string> {
    return (await this.db.query<{ id: string }>(
      `INSERT INTO extraction (source, opportunity_id, folder, scope, file_id, file_name, file_path, file_size, file_modified_at, file_hash, map_version, task_id, status)
       VALUES ('workbook', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'running') RETURNING id`,
      [i.opportunityId, i.folder, i.scope, i.fileId, i.fileName, i.filePath, i.fileSize, i.fileModifiedAt, i.fileHash, i.mapVersion, i.taskId],
    )).rows[0].id;
  }

  async complete(id: string, v: ExtractionVersion, s: { opportunityId: string; folder: string; scope: string }, x: WorkbookExtraction, summary: ExtractionSummary) {
    await this.db.transaction(async (c) => {
      await writeExtraction(c, id, x);
      // Extração refeita da mesma versão: a anterior fica no histórico como substituída.
      await c.query(
        `UPDATE extraction SET status = 'superseded', superseded_by = $5, superseded_at = now()
         WHERE id <> $5 AND source = 'workbook' AND status = 'completed' AND ${VERSION_SQL}`, [...versionParams(v), id],
      );
      await c.query(
        `UPDATE extraction SET status = 'completed', finished_at = now(), duration_ms = $2, calc_mode = $3, sheet_count = $4, sheets = $5, summary = $6, error = NULL
         WHERE id = $1`, [id, x.durationMs, x.calcMode, x.sheetCount, JSON.stringify(x.sheets), JSON.stringify(summary)],
      );
      // A planilha vigente extraída substitui a carga inicial da mesma oportunidade e escopo.
      await c.query(
        `UPDATE extraction SET status = 'superseded', superseded_by = $1, superseded_at = now(), opportunity_id = coalesce(opportunity_id, $4)
         WHERE source = 'base_json' AND status = 'completed' AND folder = $2 AND scope = $3`, [id, s.folder, s.scope, s.opportunityId],
      );
    });
  }

  async fail(id: string, error: string): Promise<void> {
    await this.db.query(`UPDATE extraction SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [id, error]);
  }

  async latest(opportunityId: string, scope: string, fileId: string): Promise<ExtractionRecord | null> {
    const r = (await this.db.query<ExtractionRow>(
      `SELECT id, status, file_id::text, file_name, file_path, file_size, file_modified_at, map_version, started_at, finished_at, duration_ms,
              error, calc_mode, sheet_count, summary
       FROM extraction WHERE source = 'workbook' AND opportunity_id = $1 AND scope = $2 AND file_id = $3 AND status <> 'superseded'
       ORDER BY started_at DESC, id DESC LIMIT 1`, [opportunityId, scope, fileId],
    )).rows[0];
    return r ? {
      id: r.id, status: r.status, fileId: r.file_id, fileName: r.file_name, filePath: r.file_path, fileSize: Number(r.file_size), fileModifiedAt: r.file_modified_at,
      mapVersion: r.map_version, startedAt: r.started_at, finishedAt: r.finished_at, durationMs: r.duration_ms, error: r.error, calcMode: r.calc_mode,
      sheetCount: r.sheet_count, summary: r.summary,
    } : null;
  }

  async latestCompletedId(opportunityId: string, scope: string, fileId: string): Promise<string | null> {
    return (await this.db.query<{ id: string }>(
      `SELECT id FROM extraction WHERE source = 'workbook' AND opportunity_id = $1 AND scope = $2 AND file_id = $3 AND status = 'completed'
       ORDER BY finished_at DESC LIMIT 1`, [opportunityId, scope, fileId],
    )).rows[0]?.id ?? null;
  }

  async findings(extractionId: string, limit: number): Promise<ExtractionFinding[]> {
    return (await this.db.query<ExtractionFinding>(
      `SELECT kind, sheet, cell, detail, expected, found FROM extraction_finding WHERE extraction_id = $1
       ORDER BY CASE kind WHEN 'identification_mismatch' THEN 0 WHEN 'length_mismatch' THEN 1 WHEN 'missing_sheet' THEN 2
                          WHEN 'formula_error' THEN 3 WHEN 'position_mismatch' THEN 4 ELSE 5 END, id LIMIT $2`, [extractionId, limit],
    )).rows;
  }

  async initialLoad(folder: string, scope: string): Promise<InitialLoadEntry[]> {
    return (await this.db.query<{ id: string; status: InitialLoadEntry['status']; file_name: string; base_calc_error: boolean | null; superseded_at: Date | null }>(
      `SELECT id, status, file_name, base_calc_error, superseded_at FROM extraction WHERE source = 'base_json' AND folder = $1 AND scope = $2 ORDER BY id`,
      [folder, scope],
    )).rows.map((r) => ({ id: r.id, status: r.status, fileName: r.file_name, baseCalcError: r.base_calc_error, supersededAt: r.superseded_at }));
  }

  async history(opportunityId: string, scope: string): Promise<ExtractionHistoryEntry[]> {
    return (await this.db.query<{ id: string; status: ExtractionHistoryEntry['status']; file_name: string; file_modified_at: Date | null; map_version: string | null; started_at: Date; finished_at: Date | null; error: string | null }>(
      `SELECT id, status, file_name, file_modified_at, map_version, started_at, finished_at, error
       FROM extraction WHERE source = 'workbook' AND opportunity_id = $1 AND scope = $2 ORDER BY started_at DESC, id DESC LIMIT 20`, [opportunityId, scope],
    )).rows.map((r) => ({
      id: r.id, status: r.status, fileName: r.file_name, fileModifiedAt: r.file_modified_at, mapVersion: r.map_version, startedAt: r.started_at,
      finishedAt: r.finished_at, error: r.error,
    }));
  }
}

/** Grava o resultado nas tabelas extraction_*: cada valor com a aba e a célula de origem. */
export async function writeExtraction(c: SqlExecutor, extractionId: string, x: WorkbookExtraction): Promise<void> {
  const id = Number(extractionId);
  await insertRows(c, 'extraction_line', {
    extraction_id: 'bigint', number: 'int', voltage_kv: 'float8', name: 'text', length_km: 'float8', datos_length_km: 'float8', length_source: 'text',
    states: 'jsonb', sheets: 'jsonb', source: 'jsonb',
  }, x.lines.map((l) => ({
    extraction_id: id, number: l.number, voltage_kv: l.voltageKv, name: l.name, length_km: l.lengthKm, datos_length_km: l.datosLengthKm,
    length_source: l.lengthSource, states: l.states, sheets: l.sheets, source: l.source,
  })));

  await insertRows(c, 'extraction_cost_group', {
    extraction_id: 'bigint', line: 'int', sheet: 'text', sort_order: 'int', section: 'text', kind: 'text', name: 'text', net_cost: 'float8',
    tax_inclusive_cost: 'float8', direct_billing: 'float8', elecnor_cost: 'float8', spare_parts_cost: 'float8', sale: 'float8',
    sale_without_insurance: 'float8', source: 'jsonb', errors: 'jsonb',
  }, x.rows.filter((r) => r.table === 'cost_groups').map((g) => ({
    extraction_id: id, line: g.line, sheet: g.sheet, sort_order: g.order, section: g.section, kind: g.kind, name: g.name,
    net_cost: num(g.values.net_cost), tax_inclusive_cost: num(g.values.tax_inclusive_cost), direct_billing: num(g.values.direct_billing),
    elecnor_cost: num(g.values.elecnor_cost), spare_parts_cost: num(g.values.spare_parts_cost), sale: num(g.values.sale),
    sale_without_insurance: num(g.values.sale_without_insurance), source: g.source, errors: orNull(g.errors),
  })));

  await insertRows(c, 'extraction_activity', {
    extraction_id: 'bigint', line: 'int', sheet: 'text', sort_order: 'int', kind: 'text', code: 'text', group_name: 'text', subgroup: 'text', name: 'text',
    unit: 'text', quantity: 'float8', unit_cost: 'float8', total_cost: 'float8', per_km: 'float8', per_tower: 'float8', sale: 'float8',
    fields: 'jsonb', source: 'jsonb', errors: 'jsonb',
  }, x.rows.filter((r) => r.table === 'activities').map((a) => ({
    extraction_id: id, line: a.line, sheet: a.sheet, sort_order: a.order, kind: a.kind, code: text(a.values.code), group_name: a.group, subgroup: a.subgroup,
    name: a.name, unit: text(a.values.unit), quantity: num(a.values.quantity), unit_cost: num(a.values.unit_cost), total_cost: num(a.values.total_cost),
    per_km: num(a.values.per_km), per_tower: num(a.values.per_tower), sale: num(a.values.sale), fields: a.values, source: a.source, errors: orNull(a.errors),
  })));

  await insertRows(c, 'extraction_risk', {
    extraction_id: 'bigint', line: 'int', sheet: 'text', sort_order: 'int', category: 'text', name: 'text', situation: 'text', perceived_risks: 'text',
    consideration: 'text', cost_impact_pct: 'float8', rating: 'text', weighting: 'float8', weighted_impact: 'float8', extra_cost: 'float8', extra_cost_pct: 'float8',
    fields: 'jsonb', source: 'jsonb', errors: 'jsonb',
  }, x.rows.filter((r) => r.table === 'risks').map((r) => ({
    extraction_id: id, line: r.line, sheet: r.sheet, sort_order: r.order, category: r.section, name: r.name, situation: text(r.values.situation),
    perceived_risks: text(r.values.perceived_risks), consideration: r.values.consideration == null ? null : String(r.values.consideration),
    cost_impact_pct: num(r.values.cost_impact_pct), rating: text(r.values.rating), weighting: num(r.values.weighting),
    weighted_impact: num(r.values.weighted_impact), extra_cost: num(r.values.extra_cost), extra_cost_pct: num(r.values.extra_cost_pct),
    fields: r.values, source: r.source, errors: orNull(r.errors),
  })));

  await insertRows(c, 'extraction_schedule', {
    extraction_id: 'bigint', line: 'int', sheet: 'text', sort_order: 'int', section: 'text', group_name: 'text', subgroup: 'text', name: 'text', unit: 'text',
    quantity: 'float8', crews: 'int', start_month: 'float8', end_month: 'float8', source: 'jsonb',
  }, x.schedule.map((s) => ({
    extraction_id: id, line: s.line, sheet: s.sheet, sort_order: s.order, section: s.section, group_name: s.group, subgroup: s.subgroup, name: s.name,
    unit: s.unit, quantity: s.quantity, crews: s.crews, start_month: s.startMonth, end_month: s.endMonth, source: s.source,
  })));

  await insertRows(c, 'extraction_histogram', {
    extraction_id: 'bigint', line: 'int', sheet: 'text', block: 'text', sort_order: 'int', code: 'text', name: 'text', unit: 'text', months: 'jsonb',
    source: 'text', name_source: 'text',
  }, x.histogram.map((h) => ({
    extraction_id: id, line: h.line, sheet: h.sheet, block: h.block, sort_order: h.order, code: h.code, name: h.name, unit: h.unit, months: h.months,
    source: h.source, name_source: h.nameSource,
  })));

  await insertRows(c, 'extraction_disbursement', {
    extraction_id: 'bigint', line: 'int', sheet: 'text', table_key: 'text', sort_order: 'int', section: 'text', kind: 'text', name: 'text', fields: 'jsonb',
    months: 'jsonb', source: 'jsonb', months_source: 'text', errors: 'jsonb',
  }, x.rows.filter((r) => r.category === 'disbursement').map((d) => ({
    extraction_id: id, line: d.line, sheet: d.sheet, table_key: d.table, sort_order: d.order, section: d.section, kind: d.kind, name: d.name,
    fields: d.values, months: d.months ?? null, source: d.source, months_source: d.monthsSource ?? null, errors: orNull(d.errors),
  })));

  await insertRows(c, 'extraction_indicator', {
    extraction_id: 'bigint', category: 'text', sheet: 'text', line: 'int', group_name: 'text', key: 'text', number_value: 'float8', text_value: 'text',
    unit: 'text', source: 'text', error: 'text',
  }, x.fields.map((f) => ({
    extraction_id: id, category: f.category, sheet: f.sheet, line: f.line, group_name: f.group, key: f.key, number_value: num(f.value),
    text_value: text(f.value), unit: f.unit ?? null, source: f.source, error: f.error ?? null,
  })));

  await insertRows(c, 'extraction_technical_datum', {
    extraction_id: 'bigint', sheet: 'text', line: 'int', group_name: 'text', key: 'text', number_value: 'float8', text_value: 'text', unit: 'text',
    source: 'text', error: 'text',
  }, x.technicalData.map((d) => ({
    extraction_id: id, sheet: d.sheet, line: d.line, group_name: d.group, key: d.key, number_value: num(d.value), text_value: text(d.value),
    unit: d.unit ?? null, source: d.source, error: d.error ?? null,
  })));

  if (x.crews.length) {
    const ids = (await c.query<{ id: string; number: number }>(
      `INSERT INTO extraction_crew (extraction_id, number, description, people, roles, source)
       SELECT $1, number, description, people, roles, source FROM jsonb_to_recordset($2::jsonb) AS x(number int, description text, people float8, roles int, source jsonb)
       ON CONFLICT (extraction_id, number) DO NOTHING
       RETURNING id, number`,
      [id, JSON.stringify(x.crews.map((e) => ({ number: e.number, description: e.description, people: e.people, roles: e.roles, source: e.source })))],
    )).rows;
    const byNumber = new Map(ids.map((r) => [r.number, Number(r.id)]));
    const seen = new Set<number>();
    // Número de equipe repetido na aba: vale o primeiro bloco (o UNIQUE descarta os demais).
    const items = x.crews.flatMap((e) => {
      if (seen.has(e.number)) return [];
      seen.add(e.number);
      return e.items.map((i) => ({
        crew_id: byNumber.get(e.number), kind: i.kind, sort_order: i.order, code: i.code, name: i.name, quantity: i.quantity, fields: i.values,
        source: i.source, errors: orNull(i.errors),
      }));
    });
    await insertRows(c, 'extraction_crew_item', {
      crew_id: 'bigint', kind: 'text', sort_order: 'int', code: 'float8', name: 'text', quantity: 'float8', fields: 'jsonb', source: 'jsonb', errors: 'jsonb',
    }, items);
  }

  await insertRows(c, 'extraction_finding', {
    extraction_id: 'bigint', kind: 'text', sheet: 'text', cell: 'text', detail: 'text', expected: 'text', found: 'text',
  }, x.findings.map((f) => ({ extraction_id: id, kind: f.kind, sheet: f.sheet, cell: f.cell ?? null, detail: f.detail, expected: f.expected ?? null, found: f.found ?? null })));
}
