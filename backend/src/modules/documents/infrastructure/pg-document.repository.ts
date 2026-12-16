import { Injectable } from '@nestjs/common';
import { Database, insertRows } from '../../../shared/database/database.js';
import type { TransactionContext } from '../../../shared/application/unit-of-work.port.js';
import { sqlOf } from '../../../shared/database/pg-unit-of-work.js';
import type { DocumentRepository, NewDocument, OpportunityDocumentState } from '../application/ports.js';

const CHUNK_COLUMNS = {
  document_id: 'bigint', position: 'integer', page: 'integer', section: 'text', locator: 'text', ocr: 'boolean', language: 'text', content: 'text',
};

@Injectable()
export class PgDocumentRepository implements DocumentRepository {
  constructor(private readonly db: Database) {}

  async replaceFileDocuments(fileId: string, opportunityId: string, docs: NewDocument[], tx: TransactionContext): Promise<string[]> {
    await sqlOf(tx).query('DELETE FROM document WHERE file_id = $1', [fileId]);
    const ids: string[] = [];
    for (const d of docs) {
      const r = await sqlOf(tx).query<{ id: string }>(
        `INSERT INTO document (file_id, opportunity_id, parent_id, member_path, name, extension, hash, kind, subtype, classified_by, section, lot,
                               delivery_date, revision, family_key, text_status, status_detail, language, pages, chunk_count, route)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21) RETURNING id`,
        [fileId, opportunityId, d.parentIndex === null ? null : ids[d.parentIndex], d.memberPath, d.name, d.extension, d.hash, d.kind, d.subtype,
          d.classifiedBy, d.section, d.lot, d.deliveryDate, d.revision, d.familyKey, d.textStatus, d.statusDetail, d.language, d.pages,
          d.chunks.length, d.route ? JSON.stringify(d.route) : null],
      );
      ids.push(r.rows[0].id);
      if (d.chunks.length) {
        await insertRows(sqlOf(tx), 'document_chunk', CHUNK_COLUMNS, d.chunks.map((c) => ({
          document_id: r.rows[0].id, position: c.position, page: c.page, section: c.section, locator: c.locator, ocr: c.ocr, language: c.language, content: c.content,
        })), 500);
      }
    }
    return ids;
  }

  async indexedWithHash(opportunityId: string, hash: string, excludeFileId: string) {
    const r = await this.db.query<{ id: string }>(
      `SELECT d.id FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND d.hash = $2 AND d.file_id <> $3 AND d.chunk_count > 0 AND f.state <> 'removed'
       ORDER BY d.id LIMIT 1`, [opportunityId, hash, excludeFileId],
    );
    return r.rows[0]?.id ?? null;
  }

  async lockOpportunity(opportunityId: string, tx: TransactionContext) {
    await sqlOf(tx).query(`SELECT pg_advisory_xact_lock(hashtext('documents:' || $1::text))`, [opportunityId]);
  }

  async opportunityState(opportunityId: string, tx: TransactionContext): Promise<OpportunityDocumentState[]> {
    const rows = (await sqlOf(tx).query<Record<string, unknown>>(
      `SELECT d.id, d.file_id, d.hash, d.section, d.parent_id, d.family_key, d.revision, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date,
              f.modified_at, d.chunk_count, d.duplicate_of, d.is_current, d.delivered
       FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND f.state <> 'removed' ORDER BY d.id`, [opportunityId],
    )).rows;
    return rows.map((r) => ({
      id: String(r.id), fileId: String(r.file_id), hash: (r.hash as string | null) ?? null, section: (r.section as string | null) ?? null,
      parentId: r.parent_id ? String(r.parent_id) : null, familyKey: String(r.family_key), revision: (r.revision as string | null) ?? null,
      deliveryDate: (r.delivery_date as string | null) ?? null, modifiedAt: r.modified_at as Date, chunkCount: Number(r.chunk_count),
      duplicateOf: r.duplicate_of ? String(r.duplicate_of) : null, isCurrent: !!r.is_current, delivered: !!r.delivered,
    }));
  }

  async updateState(updates: { id: string; duplicateOf: string | null; isCurrent: boolean; delivered: boolean }[], tx: TransactionContext) {
    await sqlOf(tx).query(
      `UPDATE document d SET duplicate_of = u.duplicate_of, is_current = u.is_current, delivered = u.delivered
       FROM jsonb_to_recordset($1::jsonb) AS u(id bigint, duplicate_of bigint, is_current boolean, delivered boolean) WHERE d.id = u.id`,
      [JSON.stringify(updates.map((u) => ({ id: u.id, duplicate_of: u.duplicateOf, is_current: u.isCurrent, delivered: u.delivered })))],
    );
  }

  async moveChunks(fromId: string, toId: string, tx: TransactionContext) {
    await sqlOf(tx).query('UPDATE document_chunk SET document_id = $2 WHERE document_id = $1', [fromId, toId]);
    // O oficial herda o resultado da leitura do conteúdo idêntico.
    await sqlOf(tx).query(
      `UPDATE document t SET chunk_count = s.chunk_count, text_status = s.text_status, status_detail = s.status_detail, language = s.language,
              pages = s.pages, route = s.route, embedding_chars = s.embedding_chars
       FROM document s WHERE s.id = $1 AND t.id = $2`, [fromId, toId],
    );
    await sqlOf(tx).query(`UPDATE document SET chunk_count = 0, embedding_chars = 0, text_status = 'skipped', status_detail = 'mesmo conteúdo do documento ' || $2::text WHERE id = $1`, [fromId, toId]);
  }

  async appendStatusDetail(documentIds: string[], detail: string) {
    if (!documentIds.length) return;
    await this.db.query(
      `UPDATE document SET status_detail = CASE WHEN status_detail IS NULL OR status_detail = '' THEN $2 ELSE status_detail || '; ' || $2 END WHERE id = ANY($1::bigint[])`,
      [documentIds, detail],
    );
  }

  async orphanedCopies(opportunityId: string, tx: TransactionContext) {
    const r = await sqlOf(tx).query<{ file_id: string }>(
      `SELECT DISTINCT d.file_id FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND d.duplicate_of IS NULL AND d.chunk_count = 0 AND d.text_status = 'skipped'
         AND d.status_detail LIKE 'mesmo conteúdo do documento %' AND f.state <> 'removed'`, [opportunityId],
    );
    return r.rows.map((x) => String(x.file_id));
  }
}
