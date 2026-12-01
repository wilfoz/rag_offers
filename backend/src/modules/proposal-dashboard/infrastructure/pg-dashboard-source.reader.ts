import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { WorkbookRef } from '../../../shared/domain/value-source.js';
import { currentWorkbook } from '../../climate/infrastructure/pg-climate-source.reader.js';
import type { DashboardData, Datum, MonthValue } from '../domain/dashboard.js';
import type { DashboardSourceReader } from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const lineOf = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const datum = (r: Row): Datum => ({
  sheet: String(r.sheet), line: lineOf(r.line), key: String(r.key),
  value: r.number_value !== null && r.number_value !== undefined ? Number(r.number_value) : str(r.text_value),
  source: str(r.source), error: str(r.error),
});

@Injectable()
export class PgDashboardSourceReader implements DashboardSourceReader {
  constructor(private readonly db: Database) {}

  async opportunity(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT id, folder, category FROM opportunity WHERE id = $1 AND removed_at IS NULL', [id])).rows[0];
    return r ? { id: String(r.id), folder: String(r.folder), category: String(r.category) } : null;
  }

  async scopes(opportunityId: string) {
    const o = await this.opportunity(opportunityId);
    if (!o || o.category !== 'auction_study') return [''];
    const rows = (await this.db.query<{ scope: string }>(
      `SELECT DISTINCT scope FROM (
         SELECT scope FROM cost_study_selection WHERE opportunity_id = $1
         UNION SELECT scope FROM extraction WHERE opportunity_id = $1 AND status = 'completed'
         UNION SELECT coalesce(lot, '') FROM document WHERE opportunity_id = $1) s ORDER BY 1`, [opportunityId],
    )).rows.map((r) => r.scope);
    return rows.length ? rows : [''];
  }

  workbook(opportunityId: string, scope: string) {
    return currentWorkbook(this.db, opportunityId, scope);
  }

  async data(workbook: WorkbookRef) {
    const id = workbook.extractionId;
    const q = async (sql: string) => (await this.db.query<Row>(sql, [id])).rows;
    const [lines, groups, indicators, towers, activities, schedule, disbursement, histogram, meta] = await Promise.all([
      q('SELECT number, name, length_km, source FROM extraction_line WHERE extraction_id = $1 ORDER BY number'),
      q('SELECT line, name, kind, net_cost, sale, source, errors FROM extraction_cost_group WHERE extraction_id = $1 ORDER BY line NULLS FIRST, sort_order'),
      q(`SELECT sheet, line, key, number_value, text_value, source, error FROM extraction_indicator
         WHERE extraction_id = $1 AND (sheet IN ('RT', 'BDI', 'K') OR sheet ~ '^R[0-9]+$')`),
      q(`SELECT sheet, line, key, number_value, text_value, source, error FROM extraction_technical_datum
         WHERE extraction_id = $1 AND sheet = 'Torres' AND key IN ('total', 'total_weight_t')`),
      q(`SELECT line, group_name, subgroup, name, unit, quantity, total_cost, sale, kind, source FROM extraction_activity WHERE extraction_id = $1 ORDER BY line, sort_order`),
      q(`SELECT line, sheet, section, group_name, subgroup, name, unit, quantity, crews, start_month, end_month, source FROM extraction_schedule WHERE extraction_id = $1 ORDER BY line, sort_order`),
      q(`SELECT line, section, name, fields, months, source, months_source FROM extraction_disbursement WHERE extraction_id = $1 AND table_key = 'totals' ORDER BY line NULLS FIRST, sort_order`),
      q(`SELECT line, block, name, months, source FROM extraction_histogram WHERE extraction_id = $1 ORDER BY line NULLS FIRST, block, sort_order`),
      q('SELECT file_modified_at FROM extraction WHERE id = $1'),
    ]);
    const months = (v: unknown): MonthValue[] => ((v as { number: number; date: string | null; value: number | null }[] | null) ?? [])
      .map((m) => ({ number: Number(m.number), date: m.date ?? null, value: m.value === null || m.value === undefined ? null : Number(m.value) }));
    const data: DashboardData = {
      workbook,
      lines: lines.map((r) => ({ number: Number(r.number), name: String(r.name), lengthKm: num(r.length_km), lengthSource: str((r.source as Record<string, string>)?.lengthKm) })),
      groups: groups.map((r) => ({ line: lineOf(r.line), name: String(r.name), kind: String(r.kind), netCost: num(r.net_cost), sale: num(r.sale), source: (r.source as Record<string, string>) ?? {}, errors: (r.errors as Record<string, string> | null) ?? null })),
      indicators: indicators.map(datum),
      towers: towers.map(datum),
      activities: activities.map((r) => ({
        line: Number(r.line), group: str(r.group_name), subgroup: str(r.subgroup), name: String(r.name), unit: str(r.unit), quantity: num(r.quantity),
        totalCost: num(r.total_cost), sale: num(r.sale), kind: String(r.kind), source: (r.source as Record<string, string>) ?? {},
      })),
      schedule: schedule.map((r) => ({
        line: Number(r.line), sheet: String(r.sheet), section: String(r.section), group: String(r.group_name), subgroup: String(r.subgroup), name: String(r.name),
        unit: String(r.unit), quantity: Number(r.quantity), crews: Number(r.crews), startMonth: num(r.start_month), endMonth: num(r.end_month), source: (r.source as Record<string, string>) ?? {},
      })),
      disbursement: disbursement.map((r) => ({
        line: lineOf(r.line), section: str(r.section), name: String(r.name), total: num((r.fields as Record<string, unknown>)?.total),
        totalSource: str((r.source as Record<string, string>)?.total), months: months(r.months), monthsSource: str(r.months_source),
      })),
      histogram: histogram.map((r) => ({ line: lineOf(r.line), block: String(r.block), name: String(r.name), months: months(r.months), source: String(r.source) })),
    };
    const reidi = data.indicators.find((i) => i.sheet === 'RT' && i.key === 'reidi');
    const modified = meta[0]?.file_modified_at;
    return {
      ...data,
      reidi: reidi && reidi.value !== null ? { value: String(reidi.value), source: reidi.source ?? '' } : null,
      fileModifiedAt: modified instanceof Date ? modified.toISOString() : str(modified),
    };
  }
}
