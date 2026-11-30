import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import { toVectorLiteral } from '../../documents/infrastructure/pg-chunk-vector.repository.js';
import type { SearchFilters } from '../domain/search-filters.js';
import type { FoundPassage, PassageSearch } from '../application/ports.js';

@Injectable()
export class PgPassageSearch implements PassageSearch {
  constructor(private readonly db: Database) {}

  async search(vector: number[], model: string, f: SearchFilters, limit: number): Promise<FoundPassage[]> {
    return this.db.transaction(async (c) => {
      // Busca aproximada com filtros: amplia a lista de candidatos e continua a varredura se os filtros descartarem muitos.
      await c.query('SET LOCAL hnsw.ef_search = 200');
      await c.query(`SET LOCAL hnsw.iterative_scan = 'relaxed_order'`);
      const r = await c.query<Record<string, unknown>>(
        `SELECT * FROM (
           SELECT c.id AS chunk_id, c.content, c.locator, c.page, c.section, c.language, c.ocr, d.id AS document_id, d.name AS document_name,
                  d.member_path, d.kind, d.subtype, d.revision, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, d.is_current,
                  f.id AS file_id, f.path AS file_path, o.id AS opportunity_id, o.folder AS opportunity_folder, o.client,
                  c.embedding <=> $1::vector AS distance
           FROM document_chunk c
           JOIN document d ON d.id = c.document_id
           JOIN file f ON f.id = d.file_id
           JOIN opportunity o ON o.id = d.opportunity_id
           WHERE c.embedding IS NOT NULL AND c.embedding_model = $2 AND d.duplicate_of IS NULL AND f.state <> 'removed' AND o.removed_at IS NULL
             AND (NOT $3 OR d.is_current)
             AND (cardinality($4::bigint[]) = 0 OR o.id = ANY($4::bigint[]))
             AND (cardinality($5::text[]) = 0 OR lower(o.client) = ANY(SELECT lower(x) FROM unnest($5::text[]) x))
             AND (cardinality($6::text[]) = 0 OR d.kind = ANY($6::text[]))
             AND (cardinality($7::float8[]) = 0 OR o.id IN (
                   SELECT e.opportunity_id FROM extraction e JOIN extraction_line l ON l.extraction_id = e.id
                   WHERE e.status = 'completed' AND l.voltage_kv = ANY($7::float8[])))
             AND ($8::date IS NULL OR coalesce(d.delivery_date, f.modified_at::date) >= $8::date)
             AND ($9::date IS NULL OR coalesce(d.delivery_date, f.modified_at::date) <= $9::date)
           ORDER BY c.embedding <=> $1::vector
           LIMIT $10) x ORDER BY distance`,
        [toVectorLiteral(vector), model, f.currentOnly, f.opportunityIds, f.clients, f.kinds, f.voltagesKv, f.from, f.to, limit],
      );
      return r.rows.map((x) => ({
        chunkId: String(x.chunk_id), content: String(x.content), locator: String(x.locator), page: x.page === null ? null : Number(x.page),
        section: (x.section as string | null) ?? null, language: (x.language as string | null) ?? null, ocr: !!x.ocr,
        documentId: String(x.document_id), documentName: String(x.document_name), memberPath: String(x.member_path), kind: String(x.kind),
        subtype: (x.subtype as string | null) ?? null, revision: (x.revision as string | null) ?? null, deliveryDate: (x.delivery_date as string | null) ?? null,
        isCurrent: !!x.is_current, fileId: String(x.file_id), filePath: String(x.file_path), opportunityId: String(x.opportunity_id),
        opportunityFolder: String(x.opportunity_folder), client: (x.client as string | null) ?? null, score: 1 - Number(x.distance),
      }));
    });
  }

  async filterOptions() {
    const opportunities = (await this.db.query<Record<string, unknown>>(
      `SELECT o.id, o.folder, o.client, o.code FROM opportunity o WHERE o.removed_at IS NULL
         AND EXISTS (SELECT 1 FROM document d WHERE d.opportunity_id = o.id) ORDER BY o.folder`,
    )).rows.map((r) => ({ id: String(r.id), folder: String(r.folder), client: (r.client as string | null) ?? null, code: (r.code as string | null) ?? null }));
    const clients = [...new Set(opportunities.map((o) => o.client).filter((c): c is string => !!c))].sort();
    const kinds = (await this.db.query<{ kind: string; n: number }>(
      `SELECT d.kind, count(*)::int AS n FROM document d JOIN file f ON f.id = d.file_id WHERE f.state <> 'removed' AND d.duplicate_of IS NULL GROUP BY d.kind ORDER BY d.kind`,
    )).rows.map((r) => ({ kind: r.kind, documents: Number(r.n) }));
    const voltagesKv = (await this.db.query<{ v: number }>(
      `SELECT DISTINCT l.voltage_kv AS v FROM extraction_line l JOIN extraction e ON e.id = l.extraction_id
       WHERE e.status = 'completed' AND l.voltage_kv IS NOT NULL ORDER BY 1`,
    )).rows.map((r) => Number(r.v));
    return { opportunities, clients, kinds, voltagesKv };
  }
}
