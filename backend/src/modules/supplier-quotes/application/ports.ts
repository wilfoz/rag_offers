import type { ProposedGroup } from '../domain/normalization.js';
import type { ExtractedItem, ExtractedQuote, QuotePage } from '../domain/quote-extraction.js';
import type { QuoteHeader } from '../domain/ranking.js';

export type QuoteStatus = 'pending' | 'queued' | 'extracting' | 'extracted' | 'no_prices' | 'no_text' | 'failed';

/** Arquivo do inventário candidato a cotação, com o documento analisado (quando houver texto). */
export interface QuoteSourceFile {
  id: string; path: string; name: string; modifiedAt: string; hash: string | null;
  documentId: string | null; textStatus: string | null; analysisStatus: string;
}

export interface QuoteRow extends QuoteHeader {
  opportunityId: string; category: string; supplierFolder: string | null; lot: number | null; family: string; supersededBy: string | null;
  status: QuoteStatus; taskId: string | null; documentId: string | null; number: string | null; paymentText: string | null;
  droppedItems: number | null; error: string | null; extractedAt: string | null; fileName: string;
}

export interface QuoteItemRow extends ExtractedItem { id: string; quoteId: string; position: number; locator: string | null }

export interface QuoteRepository {
  files(opportunityId: string): Promise<QuoteSourceFile[]>;
  /** Grava as cotações encontradas (categoria, fornecedor, lote, família, vigente) e remove as que não existem mais. */
  sync(opportunityId: string, rows: { fileId: string; category: string; supplierFolder: string | null; lot: number | null; family: string; supersededBy: string | null; documentId: string | null }[]): Promise<void>;
  list(opportunityId: string): Promise<QuoteRow[]>;
  get(id: string): Promise<QuoteRow | null>;
  setStatus(id: string, status: QuoteStatus, extra?: { taskId?: string; error?: string | null }): Promise<void>;
  saveExtraction(id: string, q: ExtractedQuote, items: ExtractedItem[], dropped: number, itemsSum: number | null, pages: QuotePage[]): Promise<void>;
  items(quoteIds: string[]): Promise<QuoteItemRow[]>;
  pages(documentId: string): Promise<QuotePage[]>;
}

export interface NormalizationRun { id: string; opportunityId: string; scope: string; category: string; status: 'queued' | 'running' | 'completed' | 'failed'; taskId: string | null; dropped: number | null; error: string | null; createdAt: string; finishedAt: string | null }

export interface CompareItemRow {
  id: string; name: string; unit: string | null;
  matches: { id: string; quoteItemId: string; factor: number; confidence: 'high' | 'low'; reason: string | null; status: 'proposed' | 'confirmed' | 'rejected' }[];
}

export interface NormalizationRepository {
  create(opportunityId: string, scope: string, category: string): Promise<string>;
  setTask(id: string, taskId: string): Promise<void>;
  run(id: string): Promise<NormalizationRun | null>;
  latest(opportunityId: string, scope: string): Promise<NormalizationRun[]>;
  start(id: string): Promise<void>;
  finish(id: string, groups: ProposedGroup[], dropped: number): Promise<void>;
  fail(id: string, error: string): Promise<void>;
  compareItems(normalizationId: string): Promise<CompareItemRow[]>;
  decide(matchId: string, status: 'confirmed' | 'rejected' | 'proposed'): Promise<{ id: string; status: string } | null>;
}

export const EXTRACT_QUOTE_TASK = 'extract_quote';
export const NORMALIZE_QUOTES_TASK = 'normalize_quote_items';
export const QUOTE_REPOSITORY = Symbol('QUOTE_REPOSITORY');
export const NORMALIZATION_REPOSITORY = Symbol('NORMALIZATION_REPOSITORY');
