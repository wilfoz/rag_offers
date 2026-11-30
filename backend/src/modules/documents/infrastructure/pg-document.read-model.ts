import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { DocumentDetail, DocumentReadModel, DocumentSummary } from '../application/ports.js';

const SELECT = `
  SELECT d.id, d.file_id, d.parent_id, f.path, d.member_path, d.name, d.extension, d.kind, d.subtype, d.classified_by, d.section, d.lot,
         to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, d.revision, d.is_current, d.duplicate_of, d.delivered, d.text_status,
         d.status_detail, d.language, d.pages, d.chunk_count, d.embedding_chars, d.analyzed_at, d.opportunity_id, d.route,
         (SELECT count(*)::int FROM document_chunk c WHERE c.document_id = d.id AND c.embedding IS NOT NULL) AS vectors
  FROM document d JOIN file f ON f.id = d.file_id`;

const toSummary = (r: Record<string, unknown>): DocumentSummary => ({
  id: String(r.id), fileId: String(r.file_id), parentId: r.parent_id ? String(r.parent_id) : null, path: String(r.path), memberPath: String(r.member_path),
  name: String(r.name), extension: String(r.extension), kind: r.kind as DocumentSummary['kind'], subtype: (r.subtype as DocumentSummary['subtype']) ?? null,
  classifiedBy: String(r.classified_by), section: (r.section as string | null) ?? null, lot: (r.lot as string | null) ?? null,
  deliveryDate: (r.delivery_date as string | null) ?? null, revision: (r.revision as string | null) ?? null, isCurrent: !!r.is_current,
  duplicateOf: r.duplicate_of ? String(r.duplicate_of) : null, delivered: !!r.delivered, textStatus: r.text_status as DocumentSummary['textStatus'],
  statusDetail: (r.status_detail as string | null) ?? null, language: (r.language as DocumentSummary['language']) ?? null,
  pages: r.pages === null ? null : Number(r.pages), chunkCount: Number(r.chunk_count), embeddingChars: Number(r.embedding_chars),
  vectors: Number(r.vectors), analyzedAt: r.analyzed_at as Date,
});

@Injectable()
export class PgDocumentReadModel implements DocumentReadModel {
  constructor(private readonly db: Database) {}

  async list(opportunityId: string, filter: { kind?: string; currentOnly?: boolean; includeDuplicates?: boolean }) {
    const r = await this.db.query<Record<string, unknown>>(
      `${SELECT} WHERE d.opportunity_id = $1 AND f.state <> 'removed' AND ($2::text IS NULL OR d.kind = $2)
         AND (NOT $3 OR d.is_current) AND ($4 OR d.duplicate_of IS NULL) ORDER BY f.path, d.member_path`,
      [opportunityId, filter.kind ?? null, !!filter.currentOnly, filter.includeDuplicates ?? true],
    );
    return r.rows.map(toSummary);
  }

  async get(documentId: string): Promise<DocumentDetail | null> {
    if (!/^\d+$/.test(documentId)) return null;
    const r = (await this.db.query<Record<string, unknown>>(`${SELECT} WHERE d.id = $1`, [documentId])).rows[0];
    if (!r) return null;
    const chunks = (await this.db.query<Record<string, unknown>>(
      `SELECT id, position, page, section, locator, ocr, language, left(content, 300) AS preview FROM document_chunk WHERE document_id = $1 ORDER BY position`, [documentId],
    )).rows.map((c) => ({
      id: String(c.id), position: Number(c.position), page: c.page === null ? null : Number(c.page), section: (c.section as string | null) ?? null,
      locator: String(c.locator), ocr: !!c.ocr, language: (c.language as string | null) ?? null, preview: String(c.preview),
    }));
    return { ...toSummary(r), opportunityId: String(r.opportunity_id), route: (r.route as DocumentDetail['route']) ?? null, chunks };
  }

  async summary(opportunityId: string) {
    const r = await this.db.query<Record<string, unknown>>(
      `SELECT d.kind, count(*)::int AS documents, count(*) FILTER (WHERE d.is_current AND d.duplicate_of IS NULL)::int AS current,
              count(*) FILTER (WHERE d.duplicate_of IS NOT NULL)::int AS duplicates, coalesce(sum(d.chunk_count), 0)::int AS chunks,
              (SELECT count(*)::int FROM document_chunk c JOIN document x ON x.id = c.document_id JOIN file g ON g.id = x.file_id
                WHERE x.opportunity_id = $1 AND x.kind = d.kind AND g.state <> 'removed' AND c.embedding IS NOT NULL) AS vectors,
              count(*) FILTER (WHERE d.text_status = 'no_text')::int AS no_text, count(*) FILTER (WHERE d.text_status = 'skipped')::int AS skipped,
              count(*) FILTER (WHERE d.text_status = 'failed')::int AS failed
       FROM document d JOIN file f ON f.id = d.file_id WHERE d.opportunity_id = $1 AND f.state <> 'removed' GROUP BY d.kind ORDER BY d.kind`, [opportunityId],
    );
    return r.rows.map((x) => ({
      kind: String(x.kind), documents: Number(x.documents), current: Number(x.current), duplicates: Number(x.duplicates), chunks: Number(x.chunks),
      vectors: Number(x.vectors), noText: Number(x.no_text), skipped: Number(x.skipped), failed: Number(x.failed),
    }));
  }
}
