import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { LonLat } from '../domain/geo.js';
import type { MonthlyClimate } from '../domain/monthly-climate.js';
import type { ClimateHistoryRecord, ClimatePointRecord, ClimateRepository, NewClimatePoint } from '../application/ports.js';

type Row = Record<string, unknown>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));

const history = (r: Row): ClimateHistoryRecord => ({
  id: String(r.id), provider: String(r.provider), latitude: Number(r.latitude), longitude: Number(r.longitude),
  gridLatitude: num(r.grid_latitude), gridLongitude: num(r.grid_longitude), elevation: num(r.elevation),
  startDate: String(r.start_date), endDate: String(r.end_date), monthly: r.monthly as MonthlyClimate[], fetchedAt: iso(r.fetched_at)!,
});

const HISTORY_COLUMNS = `id, provider, latitude, longitude, grid_latitude, grid_longitude, elevation,
  to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date, monthly, fetched_at`;

@Injectable()
export class PgClimateRepository implements ClimateRepository {
  constructor(private readonly db: Database) {}

  async selection(opportunityId: string, scope: string) {
    const r = (await this.db.query<Row>('SELECT document_ids, confirmed_at FROM climate_route_selection WHERE opportunity_id = $1 AND scope = $2', [opportunityId, scope])).rows[0];
    return r ? { documentIds: (r.document_ids as unknown[]).map(String), confirmedAt: iso(r.confirmed_at)! } : null;
  }

  async saveSelection(opportunityId: string, scope: string, documentIds: string[]) {
    await this.db.query(
      `INSERT INTO climate_route_selection (opportunity_id, scope, document_ids) VALUES ($1, $2, $3::bigint[])
       ON CONFLICT (opportunity_id, scope) DO UPDATE SET document_ids = EXCLUDED.document_ids, confirmed_at = now()`, [opportunityId, scope, documentIds],
    );
  }

  async points(opportunityId: string, scope: string): Promise<ClimatePointRecord[]> {
    return (await this.db.query<Row>(
      'SELECT * FROM climate_point WHERE opportunity_id = $1 AND scope = $2 ORDER BY origin DESC, label, id', [opportunityId, scope],
    )).rows.map((r) => ({
      id: String(r.id), origin: r.origin as ClimatePointRecord['origin'], documentId: r.document_id === null ? null : String(r.document_id), label: String(r.label),
      latitude: Number(r.latitude), longitude: Number(r.longitude), axisName: (r.axis_name as string | null) ?? null, axisLengthKm: num(r.axis_length_km),
      municipalities: (r.municipalities as string[] | null) ?? null, historyId: r.history_id === null ? null : String(r.history_id),
      distanceKm: num(r.distance_km), attemptedAt: iso(r.attempted_at), error: (r.error as string | null) ?? null,
    }));
  }

  async upsertPoint(p: NewClimatePoint, result: { historyId: string; distanceKm: number | null } | { error: string }) {
    const ok = 'historyId' in result;
    // Falha: mantém o ponto e o histórico anteriores e registra o erro; sucesso: grava o ponto novo.
    await this.db.query(
      `INSERT INTO climate_point (opportunity_id, scope, origin, document_id, label, latitude, longitude, axis_name, axis_length_km, municipalities,
                                  history_id, distance_km, attempted_at, error)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), $13)
       ON CONFLICT (opportunity_id, scope, origin, (coalesce(document_id, 0))) DO UPDATE SET
         label = CASE WHEN $14 THEN EXCLUDED.label ELSE climate_point.label END,
         latitude = CASE WHEN $14 THEN EXCLUDED.latitude ELSE climate_point.latitude END,
         longitude = CASE WHEN $14 THEN EXCLUDED.longitude ELSE climate_point.longitude END,
         axis_name = coalesce(EXCLUDED.axis_name, climate_point.axis_name),
         axis_length_km = coalesce(EXCLUDED.axis_length_km, climate_point.axis_length_km),
         municipalities = CASE WHEN $14 THEN EXCLUDED.municipalities ELSE climate_point.municipalities END,
         history_id = CASE WHEN $14 THEN EXCLUDED.history_id ELSE climate_point.history_id END,
         distance_km = CASE WHEN $14 THEN EXCLUDED.distance_km ELSE climate_point.distance_km END,
         attempted_at = now(), error = EXCLUDED.error`,
      [p.opportunityId, p.scope, p.origin, p.documentId, p.label, p.latitude, p.longitude, p.axisName, p.axisLengthKm,
        p.municipalities ? JSON.stringify(p.municipalities) : null, ok ? result.historyId : null, ok ? result.distanceKm : null, ok ? null : result.error, ok],
    );
  }

  async keepPoints(opportunityId: string, scope: string, keep: { origin: string; documentId: string | null }[]) {
    await this.db.query(
      `DELETE FROM climate_point p WHERE p.opportunity_id = $1 AND p.scope = $2
         AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset($3::jsonb) AS k(origin text, "documentId" text)
                         WHERE k.origin = p.origin AND coalesce(k."documentId", '0') = coalesce(p.document_id, 0)::text)`,
      [opportunityId, scope, JSON.stringify(keep)],
    );
  }

  async history(id: string) {
    const r = (await this.db.query<Row>(`SELECT ${HISTORY_COLUMNS} FROM climate_history WHERE id = $1`, [id])).rows[0];
    return r ? history(r) : null;
  }

  async findHistory(provider: string, point: LonLat, start: string, end: string) {
    const r = (await this.db.query<Row>(
      `SELECT ${HISTORY_COLUMNS} FROM climate_history WHERE provider = $1 AND latitude = $2 AND longitude = $3 AND start_date = $4 AND end_date = $5`,
      [provider, point[1], point[0], start, end],
    )).rows[0];
    return r ? history(r) : null;
  }

  async saveHistory(h: Omit<ClimateHistoryRecord, 'id' | 'fetchedAt'>) {
    const r = (await this.db.query<Row>(
      `INSERT INTO climate_history (provider, latitude, longitude, grid_latitude, grid_longitude, elevation, start_date, end_date, monthly)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (provider, latitude, longitude, start_date, end_date) DO UPDATE SET monthly = EXCLUDED.monthly, grid_latitude = EXCLUDED.grid_latitude,
         grid_longitude = EXCLUDED.grid_longitude, elevation = EXCLUDED.elevation, fetched_at = now()
       RETURNING ${HISTORY_COLUMNS}`,
      [h.provider, h.latitude, h.longitude, h.gridLatitude, h.gridLongitude, h.elevation, h.startDate, h.endDate, JSON.stringify(h.monthly)],
    )).rows[0];
    return history(r);
  }

  async reserveCall(limit: number) {
    const r = (await this.db.query<Row>(
      `INSERT INTO climate_api_call (day, calls) VALUES (current_date, 1)
       ON CONFLICT (day) DO UPDATE SET calls = climate_api_call.calls + 1 WHERE climate_api_call.calls < $1
       RETURNING calls`, [limit],
    )).rows[0];
    return !!r;
  }

  async callsToday() {
    const r = (await this.db.query<Row>('SELECT calls FROM climate_api_call WHERE day = current_date')).rows[0];
    return r ? Number(r.calls) : 0;
  }
}
