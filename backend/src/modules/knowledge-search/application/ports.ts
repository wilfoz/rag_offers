import type { SearchFilters } from '../domain/search-filters.js';

/** Trecho encontrado na busca, com tudo o que a citação precisa mostrar. */
export interface FoundPassage {
  chunkId: string; content: string; locator: string; page: number | null; section: string | null; language: string | null; ocr: boolean;
  documentId: string; documentName: string; memberPath: string; kind: string; subtype: string | null; revision: string | null;
  deliveryDate: string | null; isCurrent: boolean; fileId: string; filePath: string; opportunityId: string; opportunityFolder: string;
  client: string | null; score: number;
}

export interface PassageSearch {
  search(vector: number[], model: string, filters: SearchFilters, limit: number): Promise<FoundPassage[]>;
  filterOptions(): Promise<{
    opportunities: { id: string; folder: string; client: string | null; code: string | null }[];
    clients: string[]; kinds: { kind: string; documents: number }[]; voltagesKv: number[];
  }>;
}

export interface Citation {
  number: number; quote: string; chunkId: string; documentId: string; documentName: string; memberPath: string; fileId: string; filePath: string;
  locator: string; page: number | null; section: string | null; revision: string | null; deliveryDate: string | null; kind: string;
  opportunityId: string; opportunityFolder: string; client: string | null; language: string | null; isCurrent: boolean;
}

export interface QueryRecord {
  id: string; question: string; filters: SearchFilters; found: boolean; answer: string; citations: Citation[]; rejected: number;
  passages: number; translation: string | null; error: string | null; createdAt: Date;
}

export interface QueryLog {
  save(q: Omit<QueryRecord, 'id' | 'createdAt' | 'translation'>): Promise<string>;
  get(id: string): Promise<QueryRecord | null>;
  saveTranslation(id: string, text: string): Promise<void>;
  recent(limit: number): Promise<QueryRecord[]>;
}

export const PASSAGE_SEARCH = Symbol('PASSAGE_SEARCH');
export const QUERY_LOG = Symbol('QUERY_LOG');
