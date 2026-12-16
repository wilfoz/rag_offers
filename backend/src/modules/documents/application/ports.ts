import type { TransactionContext } from '../../../shared/application/unit-of-work.port.js';
import type { TextUnit, Chunk } from '../domain/chunking.js';
import type { DocumentKind, DocumentSubtype } from '../domain/document-kind.js';
import type { ExtractorKind } from '../domain/analysis-scope.js';
import type { Language } from '../domain/language.js';
import type { RouteSummary } from '../domain/route.js';

/** Arquivo do inventário a analisar, com o que a análise precisa saber da oportunidade. */
export interface AnalysisFile {
  id: string; opportunityId: string; category: string; path: string; name: string; extension: string; size: number;
  modifiedAt: Date; hash: string | null; section: string | null; deliveryDate: string | null; revision: string | null;
  state: string; absolutePath: string;
}

export interface AnalysisFileSource {
  get(fileId: string): Promise<AnalysisFile | null>;
  /** Registra a análise do arquivo (tamanho, data e hash analisados). */
  markAnalyzed(fileId: string, version: { size: number; modifiedAt: Date; hash: string | null }, tx: TransactionContext): Promise<void>;
}

/** Leitura somente leitura do conteúdo e hash. */
export interface ContentReader {
  read(absolutePath: string): Promise<Uint8Array>;
  sha256(bytes: Uint8Array): string;
}

export type TextStatus = 'text' | 'ocr' | 'no_text' | 'skipped' | 'failed';

export interface ExtractedContent {
  units: TextUnit[];
  pages: number | null;
  textStatus: Exclude<TextStatus, 'skipped'>;
  detail: string | null;
  /** Início do texto, usado como título na classificação. */
  title: string;
  route: RouteSummary | null;
}

export interface TextExtractor {
  extract(kind: Exclude<ExtractorKind, 'zip'>, bytes: Uint8Array, name: string): Promise<ExtractedContent>;
  ocrAvailable(): Promise<boolean>;
}

export interface ArchiveEntry { path: string; bytes: Uint8Array }
export interface ArchiveReader {
  /** Arquivos internos do ZIP (sem pastas), dentro dos limites; `truncated` explica o que ficou de fora. */
  entries(bytes: Uint8Array, limits: { maxFiles: number; maxBytes: number }): Promise<{ entries: ArchiveEntry[]; truncated: string | null }>;
}

/** Documento a gravar; `parentIndex` aponta para o documento pai na mesma lista (arquivos de um ZIP). */
export interface NewDocument {
  parentIndex: number | null; memberPath: string; name: string; extension: string; hash: string | null;
  kind: DocumentKind; subtype: DocumentSubtype | null; classifiedBy: 'rule' | 'model' | 'default';
  section: string | null; lot: string | null; deliveryDate: string | null; revision: string | null; familyKey: string;
  textStatus: TextStatus; statusDetail: string | null; language: Language | null; pages: number | null;
  route: RouteSummary | null; chunks: Chunk[];
}

export interface OpportunityDocumentState {
  id: string; fileId: string; hash: string | null; section: string | null; parentId: string | null; familyKey: string;
  revision: string | null; deliveryDate: string | null; modifiedAt: Date; chunkCount: number;
  duplicateOf: string | null; isCurrent: boolean; delivered: boolean;
}

export interface DocumentRepository {
  /** Substitui os documentos do arquivo (e os seus trechos); devolve os ids na ordem da lista. */
  replaceFileDocuments(fileId: string, opportunityId: string, docs: NewDocument[], tx: TransactionContext): Promise<string[]>;
  /** Documento já indexado (com trechos) de mesmo conteúdo na oportunidade, de outro arquivo. */
  indexedWithHash(opportunityId: string, hash: string, excludeFileId: string): Promise<string | null>;
  lockOpportunity(opportunityId: string, tx: TransactionContext): Promise<void>;
  opportunityState(opportunityId: string, tx: TransactionContext): Promise<OpportunityDocumentState[]>;
  updateState(updates: { id: string; duplicateOf: string | null; isCurrent: boolean; delivered: boolean }[], tx: TransactionContext): Promise<void>;
  moveChunks(fromId: string, toId: string, tx: TransactionContext): Promise<void>;
  appendStatusDetail(documentIds: string[], detail: string): Promise<void>;
  /** Arquivos cujas cópias ficaram sem conteúdo porque o original mudou ou saiu: precisam de nova análise. */
  orphanedCopies(opportunityId: string, tx: TransactionContext): Promise<string[]>;
}

export interface EmbeddingIndexState { model: string; dimension: number; status: 'ready' | 'reindexing'; columnDimension: number }

export interface ChunkVectorRepository {
  indexState(): Promise<EmbeddingIndexState | null>;
  setIndex(model: string, dimension: number, status: 'ready' | 'reindexing'): Promise<void>;
  /** Troca a dimensão da coluna de vetores (apaga todos os vetores e refaz o índice HNSW). */
  resizeColumn(dimension: number): Promise<void>;
  clearVectorsNotFrom(model: string, dimension: number): Promise<number>;
  /** Trechos sem vetor do modelo informado; com `documentIds`, só desses documentos. */
  pendingChunks(model: string, limit: number, documentIds?: string[]): Promise<{ id: string; documentId: string; content: string }[]>;
  saveVectors(rows: { id: string; documentId: string; vector: number[]; chars: number }[], model: string, dimension: number): Promise<void>;
  countPending(model: string): Promise<number>;
}

export const ANALYSIS_FILE_SOURCE = Symbol('ANALYSIS_FILE_SOURCE');
export const CONTENT_READER = Symbol('CONTENT_READER');
export const TEXT_EXTRACTOR = Symbol('TEXT_EXTRACTOR');
export const ARCHIVE_READER = Symbol('ARCHIVE_READER');
export const DOCUMENT_REPOSITORY = Symbol('DOCUMENT_REPOSITORY');
export const CHUNK_VECTOR_REPOSITORY = Symbol('CHUNK_VECTOR_REPOSITORY');
export const ANALYSIS_LIMITS = Symbol('ANALYSIS_LIMITS');

export interface DocumentSummary {
  id: string; fileId: string; parentId: string | null; path: string; memberPath: string; name: string; extension: string;
  kind: DocumentKind; subtype: DocumentSubtype | null; classifiedBy: string; section: string | null; lot: string | null;
  deliveryDate: string | null; revision: string | null; isCurrent: boolean; duplicateOf: string | null; delivered: boolean;
  textStatus: TextStatus; statusDetail: string | null; language: Language | null; pages: number | null; chunkCount: number;
  embeddingChars: number; vectors: number; analyzedAt: Date;
}

export interface DocumentDetail extends DocumentSummary {
  opportunityId: string; route: RouteSummary | null;
  chunks: { id: string; position: number; page: number | null; section: string | null; locator: string; ocr: boolean; language: string | null; preview: string }[];
}

export interface DocumentReadModel {
  list(opportunityId: string, filter: { kind?: string; currentOnly?: boolean; includeDuplicates?: boolean }): Promise<DocumentSummary[]>;
  get(documentId: string): Promise<DocumentDetail | null>;
  summary(opportunityId: string): Promise<{ kind: string; documents: number; current: number; duplicates: number; chunks: number; vectors: number; noText: number; skipped: number; failed: number }[]>;
}
export const DOCUMENT_READ_MODEL = Symbol('DOCUMENT_READ_MODEL');
