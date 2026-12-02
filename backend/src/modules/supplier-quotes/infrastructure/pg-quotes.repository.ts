import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { ProposedGroup } from '../domain/normalization.js';
import type { ExtractedItem, ExtractedQuote, QuotePage } from '../domain/quote-extraction.js';
import type { CompareItemRow, NormalizationRepository, NormalizationRun, QuoteItemRow, QuoteRepository, QuoteRow, QuoteSourceFile, QuoteStatus } from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v));
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : str(v)?.slice(0, 10) ?? null);

const quoteOf = (r: Row): QuoteRow => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), fileId: String(r.file_id), path: String(r.path), fileName: String(r.name), category: String(r.category), supplierFolder: str(r.supplier_folder),
  lot: num(r.lot), family: String(r.family), supersededBy: str(r.superseded_by), status: r.status as QuoteStatus, taskId: str(r.task_id), documentId: str(r.document_id),
  supplier: str(r.supplier) ?? '', number: str(r.number), date: day(r.quote_date), validUntil: day(r.valid_until), validityDays: num(r.validity_days),
  currency: str(r.currency), taxes: (r.taxes as QuoteRow['taxes']) ?? 'not_informed', taxRatePct: num(r.tax_rate_pct), taxText: str(r.tax_text),
  freight: (r.freight as QuoteRow['freight']) ?? 'not_informed', freightValue: num(r.freight_value), freightText: str(r.freight_text), paymentText: str(r.payment_text),
  total: num(r.total), itemsSum: num(r.items_sum), droppedItems: num(r.dropped_items), error: str(r.error), extractedAt: iso(r.extracted_at),
});

@Injectable()
export class PgQuoteRepository implements QuoteRepository {
  constructor(private readonly db: Database) {}

  async files(opportunityId: string): Promise<QuoteSourceFile[]> {
    return (await this.db.query<Row>(
      `SELECT f.id, f.path, f.name, f.modified_at, f.hash, f.analysis_status,
              (SELECT d.id FROM document d WHERE d.file_id = f.id AND coalesce(d.member_path, '') = '' ORDER BY d.id DESC LIMIT 1) AS document_id,
              (SELECT d.text_status FROM document d WHERE d.file_id = f.id AND coalesce(d.member_path, '') = '' ORDER BY d.id DESC LIMIT 1) AS text_status
       FROM file f WHERE f.opportunity_id = $1 AND f.state <> 'removed' AND f.path ~* 'cota' ORDER BY f.path`, [opportunityId],
    )).rows.map((r) => ({
      id: String(r.id), path: String(r.path), name: String(r.name), modifiedAt: iso(r.modified_at) ?? '', hash: str(r.hash),
      documentId: str(r.document_id), textStatus: str(r.text_status), analysisStatus: String(r.analysis_status),
    }));
  }

  async sync(opportunityId: string, rows: Parameters<QuoteRepository['sync']>[1]) {
    await this.db.transaction(async (c) => {
      const ids = rows.map((r) => r.fileId);
      await c.query('DELETE FROM quote WHERE opportunity_id = $1 AND NOT (file_id = ANY($2::bigint[]))', [opportunityId, ids]);
      for (const r of rows) {
        await c.query(
          `INSERT INTO quote (opportunity_id, file_id, category, supplier_folder, lot, family, superseded_by, document_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (file_id) DO UPDATE SET category = EXCLUDED.category, supplier_folder = EXCLUDED.supplier_folder, lot = EXCLUDED.lot,
             family = EXCLUDED.family, superseded_by = EXCLUDED.superseded_by, document_id = coalesce(EXCLUDED.document_id, quote.document_id)`,
          [opportunityId, r.fileId, r.category, r.supplierFolder, r.lot, r.family, r.supersededBy, r.documentId],
        );
      }
    });
  }

  private readonly select = `SELECT q.*, f.path, f.name FROM quote q JOIN file f ON f.id = q.file_id`;

  async list(opportunityId: string) {
    return (await this.db.query<Row>(`${this.select} WHERE q.opportunity_id = $1 ORDER BY q.category, q.supplier_folder NULLS LAST, f.name`, [opportunityId])).rows.map(quoteOf);
  }

  async get(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>(`${this.select} WHERE q.id = $1`, [id])).rows[0];
    return r ? quoteOf(r) : null;
  }

  async setStatus(id: string, status: QuoteStatus, extra: { taskId?: string; error?: string | null } = {}) {
    await this.db.query(
      `UPDATE quote SET status = $2, task_id = coalesce($3, task_id), error = CASE WHEN $4::boolean THEN $5 ELSE error END WHERE id = $1`,
      [id, status, extra.taskId ?? null, extra.error !== undefined, extra.error ?? null],
    );
  }

  async saveExtraction(id: string, q: ExtractedQuote, items: ExtractedItem[], dropped: number, itemsSum: number | null, pages: QuotePage[]) {
    await this.db.transaction(async (c) => {
      await c.query(
        `UPDATE quote SET supplier = $2, number = $3, quote_date = $4, valid_until = $5, validity_days = $6, currency = $7, taxes = $8, tax_rate_pct = $9,
           tax_text = $10, freight = $11, freight_value = $12, freight_text = $13, payment_text = $14, total = $15, items_sum = $16, dropped_items = $17, extracted_at = now()
         WHERE id = $1`,
        [id, q.supplier, q.number, q.date, q.validUntil, q.validityDays, q.currency, q.taxes, q.taxRatePct, q.taxText, q.freight, q.freightValue, q.freightText,
          q.paymentText, q.total, itemsSum, dropped],
      );
      await c.query('DELETE FROM quote_item WHERE quote_id = $1', [id]);
      for (const [i, it] of items.entries()) {
        const locator = it.page !== null ? pages.find((p) => p.page === it.page)?.locator ?? `página ${it.page}` : null;
        await c.query(
          'INSERT INTO quote_item (quote_id, position, description, unit, quantity, unit_price, total_price, page, locator) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
          [id, i, it.description, it.unit, it.quantity, it.unitPrice, it.totalPrice, it.page, locator],
        );
      }
    });
  }

  async items(quoteIds: string[]): Promise<QuoteItemRow[]> {
    if (!quoteIds.length) return [];
    return (await this.db.query<Row>('SELECT * FROM quote_item WHERE quote_id = ANY($1::bigint[]) ORDER BY quote_id, position', [quoteIds])).rows.map((r) => ({
      id: String(r.id), quoteId: String(r.quote_id), position: Number(r.position), description: String(r.description), unit: str(r.unit), quantity: num(r.quantity),
      unitPrice: num(r.unit_price), totalPrice: num(r.total_price), page: num(r.page), locator: str(r.locator),
    }));
  }

  /** Texto do documento por página, a partir dos trechos da análise. */
  async pages(documentId: string): Promise<QuotePage[]> {
    const rows = (await this.db.query<Row>('SELECT page, locator, content FROM document_chunk WHERE document_id = $1 ORDER BY position', [documentId])).rows;
    const out = new Map<number, QuotePage>();
    for (const r of rows) {
      const page = num(r.page) ?? 1;
      const p = out.get(page) ?? { page, locator: str(r.locator) ?? `página ${page}`, text: '' };
      p.text += `${p.text ? '\n' : ''}${String(r.content)}`;
      out.set(page, p);
    }
    return [...out.values()].sort((a, b) => a.page - b.page);
  }
}

const runOf = (r: Row): NormalizationRun => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), category: String(r.category), status: r.status as NormalizationRun['status'],
  taskId: str(r.task_id), dropped: num(r.dropped), error: str(r.error), createdAt: iso(r.created_at)!, finishedAt: iso(r.finished_at),
});

@Injectable()
export class PgNormalizationRepository implements NormalizationRepository {
  constructor(private readonly db: Database) {}

  async create(opportunityId: string, scope: string, category: string) {
    return String((await this.db.query<Row>(`INSERT INTO quote_normalization (opportunity_id, scope, category, status) VALUES ($1, $2, $3, 'queued') RETURNING id`, [opportunityId, scope, category])).rows[0].id);
  }

  async setTask(id: string, taskId: string) { await this.db.query('UPDATE quote_normalization SET task_id = $2 WHERE id = $1', [id, taskId]); }

  async run(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT * FROM quote_normalization WHERE id = $1', [id])).rows[0];
    return r ? runOf(r) : null;
  }

  /** Última normalização de cada categoria do escopo. */
  async latest(opportunityId: string, scope: string) {
    return (await this.db.query<Row>(
      'SELECT DISTINCT ON (category) * FROM quote_normalization WHERE opportunity_id = $1 AND scope = $2 ORDER BY category, id DESC', [opportunityId, scope],
    )).rows.map(runOf);
  }

  async start(id: string) { await this.db.query(`UPDATE quote_normalization SET status = 'running', error = NULL WHERE id = $1`, [id]); }

  async finish(id: string, groups: ProposedGroup[], dropped: number) {
    await this.db.transaction(async (c) => {
      for (const [i, g] of groups.entries()) {
        const cid = (await c.query<Row>('INSERT INTO quote_compare_item (normalization_id, position, name, unit) VALUES ($1, $2, $3, $4) RETURNING id', [id, i, g.name, g.unit])).rows[0].id;
        for (const m of g.matches) {
          await c.query(
            `INSERT INTO quote_item_match (compare_item_id, quote_item_id, factor, confidence, reason, status) VALUES ($1, $2, $3, $4, $5, 'proposed')`,
            [cid, m.itemId, m.factor, m.confidence, m.reason],
          );
        }
      }
      await c.query(`UPDATE quote_normalization SET status = 'completed', dropped = $2, finished_at = now() WHERE id = $1`, [id, dropped]);
    });
  }

  async fail(id: string, error: string) {
    await this.db.query(`UPDATE quote_normalization SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [id, error.slice(0, 2000)]);
  }

  async compareItems(normalizationId: string): Promise<CompareItemRow[]> {
    const items = (await this.db.query<Row>('SELECT * FROM quote_compare_item WHERE normalization_id = $1 ORDER BY position', [normalizationId])).rows;
    const matches = (await this.db.query<Row>(
      'SELECT m.* FROM quote_item_match m JOIN quote_compare_item c ON c.id = m.compare_item_id WHERE c.normalization_id = $1 ORDER BY m.id', [normalizationId],
    )).rows;
    return items.map((c) => ({
      id: String(c.id), name: String(c.name), unit: str(c.unit),
      matches: matches.filter((m) => String(m.compare_item_id) === String(c.id)).map((m) => ({
        id: String(m.id), quoteItemId: String(m.quote_item_id), factor: Number(m.factor), confidence: m.confidence as 'high' | 'low', reason: str(m.reason),
        status: m.status as 'proposed' | 'confirmed' | 'rejected',
      })),
    }));
  }

  async decide(matchId: string, status: 'confirmed' | 'rejected' | 'proposed') {
    if (!/^\d+$/.test(matchId)) return null;
    const r = (await this.db.query<Row>(
      `UPDATE quote_item_match SET status = $2, decided_at = CASE WHEN $2 = 'proposed' THEN NULL ELSE now() END WHERE id = $1 RETURNING id, status`, [matchId, status],
    )).rows[0];
    return r ? { id: String(r.id), status: String(r.status) } : null;
  }
}
