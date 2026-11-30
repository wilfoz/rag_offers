import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import { effectivePath } from '../../documents/domain/effective-path.js';
import type { WorkbookFact } from '../domain/requirement.js';
import type { ClientDocument, DeliveryDocumentRef, DocumentChunk, OpportunityRef, RfpSourceReader, WorkbookFactsReader } from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

@Injectable()
export class PgRfpSourceReader implements RfpSourceReader {
  constructor(private readonly db: Database) {}

  async opportunity(id: string): Promise<OpportunityRef | null> {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT id, folder, code, client, category FROM opportunity WHERE id = $1 AND removed_at IS NULL', [id])).rows[0];
    return r ? { id: String(r.id), folder: String(r.folder), code: str(r.code), client: str(r.client), category: String(r.category) } : null;
  }

  async clientDocuments(opportunityId: string, scope: string): Promise<ClientDocument[]> {
    const rows = (await this.db.query<Row>(
      `SELECT d.id, d.file_id, d.member_path, d.name, f.path, d.subtype, d.extension, d.revision, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date,
              d.pages, d.chunk_count, d.language, o.category
       FROM document d JOIN file f ON f.id = d.file_id JOIN opportunity o ON o.id = d.opportunity_id
       WHERE d.opportunity_id = $1 AND d.kind = 'client' AND coalesce(d.lot, '') = $2 AND d.is_current AND d.duplicate_of IS NULL
         AND d.chunk_count > 0 AND f.state <> 'removed'
       ORDER BY f.path, d.member_path`, [opportunityId, scope],
    )).rows;
    return rows.map((r) => {
      const memberFolders = String(r.member_path).split('/').slice(0, -1);
      return {
        id: String(r.id), fileId: String(r.file_id), memberPath: String(r.member_path), name: String(r.name), path: String(r.path),
        folders: [...effectivePath(String(r.path), String(r.category)).folders, ...memberFolders], subtype: str(r.subtype), extension: String(r.extension),
        revision: str(r.revision), deliveryDate: str(r.delivery_date), pages: r.pages === null ? null : Number(r.pages), chunkCount: Number(r.chunk_count),
        language: str(r.language),
      };
    });
  }

  async deliveryDocuments(opportunityId: string, scope: string): Promise<DeliveryDocumentRef[]> {
    const rows = (await this.db.query<Row>(
      `SELECT d.id, d.family_key, d.name, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, d.revision, d.hash, f.modified_at,
              f.state = 'removed' AS removed, d.file_id, f.path, d.member_path
       FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND d.kind = 'client' AND coalesce(d.lot, '') = $2 AND d.duplicate_of IS NULL
         AND (d.chunk_count > 0 OR d.text_status IN ('no_text', 'failed') OR (d.text_status = 'skipped' AND d.extension <> 'zip'))`,
      [opportunityId, scope],
    )).rows;
    return rows.map((r) => ({
      id: String(r.id), familyKey: String(r.family_key), name: String(r.name), deliveryDate: str(r.delivery_date), revision: str(r.revision),
      hash: str(r.hash), modifiedAt: r.modified_at as Date, removed: !!r.removed, fileId: String(r.file_id), path: String(r.path), memberPath: String(r.member_path),
    }));
  }

  async scopes(opportunityId: string) {
    return (await this.db.query<Row>(
      `SELECT coalesce(d.lot, '') AS scope, count(*)::int AS n FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND d.kind = 'client' AND d.duplicate_of IS NULL AND f.state <> 'removed' GROUP BY 1 ORDER BY 1`, [opportunityId],
    )).rows.map((r) => ({ scope: String(r.scope), documents: Number(r.n) }));
  }

  async costWorkbook(extractionId: string) {
    const r = (await this.db.query<Row>(
      'SELECT e.file_id, e.file_name, coalesce(f.path, e.file_path) AS path, f.revision FROM extraction e LEFT JOIN file f ON f.id = e.file_id WHERE e.id = $1', [extractionId],
    )).rows[0];
    return r ? { fileId: str(r.file_id), fileName: String(r.file_name), path: str(r.path), revision: str(r.revision) } : null;
  }

  async chunks(documentIds: string[]): Promise<DocumentChunk[]> {
    if (!documentIds.length) return [];
    return (await this.db.query<Row>(
      'SELECT id, document_id, position, locator, content FROM document_chunk WHERE document_id = ANY($1::bigint[]) ORDER BY document_id, position', [documentIds],
    )).rows.map((r) => ({ id: String(r.id), documentId: String(r.document_id), position: Number(r.position), locator: String(r.locator), content: String(r.content) }));
  }
}

const fmt = (n: unknown) => (typeof n === 'number' || (typeof n === 'string' && n !== '' && !Number.isNaN(Number(n)))
  ? Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : String(n ?? ''));
/** "CR1!J57" → aba e célula. */
const cellOf = (ref: unknown, fallbackSheet: string) => {
  const s = typeof ref === 'string' ? ref : '';
  const i = s.lastIndexOf('!');
  return i > 0 ? { sheet: s.slice(0, i), cell: s.slice(i + 1) } : { sheet: fallbackSheet, cell: null };
};

/** Fatos da planilha de custo vigente: atividades, cronograma, dados técnicos e indicadores, com aba e célula. */
@Injectable()
export class PgWorkbookFactsReader implements WorkbookFactsReader {
  constructor(private readonly db: Database) {}

  async current(opportunityId: string, scope: string) {
    const e = (await this.db.query<Row>(
      `SELECT e.id, e.file_name FROM cost_study_selection s JOIN extraction e ON e.file_id = s.file_id
       WHERE s.opportunity_id = $1 AND s.scope = $2 AND s.role = 'current' AND e.source = 'workbook' AND e.status = 'completed'
       ORDER BY e.finished_at DESC LIMIT 1`, [opportunityId, scope],
    )).rows[0];
    if (!e) return null;
    const id = String(e.id);
    const facts: WorkbookFact[] = [];
    const push = (f: Omit<WorkbookFact, 'id'>) => facts.push({ ...f, id: `F${facts.length + 1}` });

    const schedule = (await this.db.query<Row>(
      'SELECT sheet, name, group_name, unit, quantity, crews, start_month, end_month, source FROM extraction_schedule WHERE extraction_id = $1 ORDER BY sheet, sort_order', [id],
    )).rows;
    const timed = schedule.filter((s) => s.start_month !== null && s.end_month !== null);
    if (timed.length) {
      const start = Math.min(...timed.map((s) => Number(s.start_month)));
      const last = timed.reduce((a, b) => (Number(b.end_month) > Number(a.end_month) ? b : a));
      const src = cellOf((last.source as Record<string, unknown>).endMonth, String(last.sheet));
      push({ label: 'Prazo total do cronograma da planilha (meses)', value: `${fmt(Number(last.end_month) - start)} meses (do mês ${fmt(start)} ao mês ${fmt(last.end_month)})`, ...src, general: true });
    }
    for (const s of schedule) {
      const src = cellOf((s.source as Record<string, unknown>).quantity, String(s.sheet));
      push({ label: `Cronograma ${s.sheet}: ${s.name} (${s.group_name})`, value: `${fmt(s.quantity)} ${s.unit}, ${s.crews} equipe(s), mês ${fmt(s.start_month)} a ${fmt(s.end_month)}`, ...src });
    }
    const activities = (await this.db.query<Row>(
      `SELECT sheet, name, group_name, unit, quantity, source FROM extraction_activity WHERE extraction_id = $1 AND kind = 'item' AND quantity IS NOT NULL ORDER BY sheet, sort_order`, [id],
    )).rows;
    for (const a of activities) {
      const src = cellOf((a.source as Record<string, unknown>).quantity, String(a.sheet));
      push({ label: `Atividade ${a.sheet}: ${a.name}${a.group_name ? ` (${a.group_name})` : ''}`, value: `${fmt(a.quantity)} ${a.unit ?? ''}`.trim(), ...src });
    }
    const data = (await this.db.query<Row>(
      `SELECT 'technical' AS origin, sheet, group_name, key, number_value, text_value, unit, source FROM extraction_technical_datum WHERE extraction_id = $1 AND error IS NULL
       UNION ALL
       SELECT category, sheet, group_name, key, number_value, text_value, unit, source FROM extraction_indicator WHERE extraction_id = $1 AND error IS NULL`, [id],
    )).rows;
    for (const d of data) {
      const value = d.number_value !== null ? `${fmt(d.number_value)}${d.unit ? ` ${d.unit}` : ''}` : String(d.text_value ?? '');
      if (!value) continue;
      push({ label: `${d.sheet} · ${d.group_name} · ${d.key}`, value, ...cellOf(d.source, String(d.sheet)) });
    }
    return { extractionId: id, fileName: String(e.file_name), facts };
  }
}
