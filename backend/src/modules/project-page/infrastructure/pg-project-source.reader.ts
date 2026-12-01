import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import { currentWorkbook } from '../../climate/infrastructure/pg-climate-source.reader.js';
import { toVectorLiteral } from '../../documents/infrastructure/pg-chunk-vector.repository.js';
import type { CellDatum, LineData, WorkbookData } from '../domain/page-fields.js';
import type { ProjectPassage, ProjectSourceReader } from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const value = (r: Row) => (r.text_value !== null && r.text_value !== undefined ? String(r.text_value) : r.number_value === null || r.number_value === undefined ? null : Number(r.number_value));

@Injectable()
export class PgProjectSourceReader implements ProjectSourceReader {
  constructor(private readonly db: Database) {}

  async opportunity(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT id, folder, code, client, project, category FROM opportunity WHERE id = $1 AND removed_at IS NULL', [id])).rows[0];
    return r ? { id: String(r.id), folder: String(r.folder), code: str(r.code), client: str(r.client), project: str(r.project), category: String(r.category) } : null;
  }

  async scopes(opportunityId: string) {
    const o = await this.opportunity(opportunityId);
    if (!o || o.category !== 'auction_study') return [''];
    const rows = (await this.db.query<{ scope: string }>(
      `SELECT DISTINCT scope FROM (
         SELECT coalesce(lot, '') AS scope FROM document WHERE opportunity_id = $1
         UNION SELECT scope FROM cost_study_selection WHERE opportunity_id = $1
         UNION SELECT scope FROM extraction WHERE opportunity_id = $1 AND status = 'completed') s
       ORDER BY 1`, [opportunityId],
    )).rows.map((r) => r.scope);
    return rows.length ? rows : [''];
  }

  async workbook(opportunityId: string, scope: string): Promise<WorkbookData | null> {
    const ref = await currentWorkbook(this.db, opportunityId, scope);
    if (!ref) return null;
    const id = ref.extractionId;
    const lines: LineData[] = (await this.db.query<Row>(
      'SELECT number, name, voltage_kv, length_km, states, source FROM extraction_line WHERE extraction_id = $1 ORDER BY number', [id],
    )).rows.map((r) => ({
      number: Number(r.number), name: String(r.name), voltageKv: r.voltage_kv === null ? null : Number(r.voltage_kv), lengthKm: r.length_km === null ? null : Number(r.length_km),
      states: ((r.states as { state: string; share: number }[] | null) ?? []).map((s) => ({ state: String(s.state ?? ''), share: Number(s.share ?? 0) })),
      source: (r.source as Record<string, string>) ?? {},
    }));
    const indicators: CellDatum[] = (await this.db.query<Row>(
      `SELECT sheet, line, group_name, key, text_value, number_value, source FROM extraction_indicator
       WHERE extraction_id = $1 AND sheet ~ '^R[0-9]+$' AND key IN ('circuits', 'conductor_type', 'conductors_per_phase', 'towers')`, [id],
    )).rows.map((r) => ({ sheet: String(r.sheet), line: r.line === null ? null : Number(r.line), group: String(r.group_name), key: String(r.key), value: value(r), source: str(r.source) }));
    const technical: CellDatum[] = (await this.db.query<Row>(
      `SELECT sheet, line, group_name, key, text_value, number_value, source FROM extraction_technical_datum
       WHERE extraction_id = $1 AND (sheet IN ('Torres', 'Condutores', 'CG', 'Suelos', 'Travessias')
         OR (sheet = 'Cadenas' AND key LIKE 'string|%|insulator_type') OR (sheet = 'Info&Cond' AND group_name = 'conditions'))
       ORDER BY sheet, line, id`, [id],
    )).rows.map((r) => ({ sheet: String(r.sheet), line: r.line === null ? null : Number(r.line), group: String(r.group_name), key: String(r.key), value: value(r), source: str(r.source) }));
    return { ref, lines, indicators, technical };
  }

  async firstDelivery(opportunityId: string, scope: string) {
    const r = (await this.db.query<Row>(
      `SELECT to_char(d.delivery_date, 'YYYY-MM-DD') AS date, f.id AS file_id, f.path
       FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND coalesce(d.lot, '') = $2 AND d.kind = 'client' AND d.delivery_date IS NOT NULL AND f.state <> 'removed'
       ORDER BY d.delivery_date, f.path LIMIT 1`, [opportunityId, scope],
    )).rows[0];
    return r ? { date: String(r.date), fileId: String(r.file_id), path: String(r.path) } : null;
  }

  async pendingFiles(opportunityId: string) {
    return (await this.db.query<{ id: string }>(
      `SELECT id FROM file WHERE opportunity_id = $1 AND analysis_status = 'pending' AND state <> 'removed' ORDER BY path`, [opportunityId],
    )).rows.map((r) => String(r.id));
  }

  async searchClientPassages(vector: number[], model: string, opportunityId: string, scope: string, limit: number): Promise<ProjectPassage[]> {
    return this.db.transaction(async (c) => {
      // Filtro forte (uma oportunidade): amplia os candidatos e continua a varredura se o filtro descartar muitos.
      await c.query('SET LOCAL hnsw.ef_search = 400');
      await c.query(`SET LOCAL hnsw.iterative_scan = 'relaxed_order'`);
      const r = await c.query<Row>(
        `SELECT * FROM (
           SELECT ch.id AS chunk_id, ch.content, ch.locator, d.id AS document_id, d.name AS document_name, d.member_path, d.revision,
                  to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, f.id AS file_id, f.path, ch.embedding <=> $1::vector AS distance
           FROM document_chunk ch JOIN document d ON d.id = ch.document_id JOIN file f ON f.id = d.file_id
           WHERE ch.embedding IS NOT NULL AND ch.embedding_model = $2 AND d.opportunity_id = $3 AND coalesce(d.lot, '') = $4
             AND d.kind = 'client' AND d.is_current AND d.duplicate_of IS NULL AND f.state <> 'removed'
           ORDER BY ch.embedding <=> $1::vector LIMIT $5) x ORDER BY distance`,
        [toVectorLiteral(vector), model, opportunityId, scope, limit],
      );
      return r.rows.map((x) => ({
        chunkId: String(x.chunk_id), documentId: String(x.document_id), documentName: String(x.document_name), memberPath: String(x.member_path ?? ''),
        fileId: String(x.file_id), path: String(x.path), locator: String(x.locator), content: String(x.content), revision: str(x.revision), deliveryDate: str(x.delivery_date),
      }));
    });
  }
}
