import type { WorkbookExtraction } from '@rag-ofertas/spreadsheets';
import type { ExtractionSummary } from '../domain/extraction-summary.js';
import type { BaseFile, InitialLoadResult } from '../domain/initial-load.js';

export type ExtractionStatus = 'running' | 'completed' | 'failed' | 'superseded';

/** Versão de uma extração: arquivo, data de modificação, tamanho e versão do mapa. */
export interface ExtractionVersion { fileId: string; fileModifiedAt: Date; fileSize: number; mapVersion: string }

export interface ExtractionRecord {
  id: string; status: ExtractionStatus; fileId: string; fileName: string; filePath: string | null; fileSize: number; fileModifiedAt: Date;
  mapVersion: string; startedAt: Date; finishedAt: Date | null; durationMs: number | null; error: string | null; calcMode: string | null;
  sheetCount: number | null; summary: ExtractionSummary | null;
}

export interface ExtractionFinding { kind: string; sheet: string | null; cell: string | null; detail: string; expected: string | null; found: string | null }
export interface InitialLoadEntry { id: string; status: ExtractionStatus; fileName: string; baseCalcError: boolean | null; supersededAt: Date | null }
export interface ExtractionHistoryEntry { id: string; status: ExtractionStatus; fileName: string; fileModifiedAt: Date | null; mapVersion: string | null; startedAt: Date; finishedAt: Date | null; error: string | null }

export interface StartExtraction extends ExtractionVersion {
  opportunityId: string; folder: string; scope: string; fileName: string; filePath: string | null; fileHash: string | null; taskId: string | null;
}

export interface ExtractionRepository {
  findCompleted(version: ExtractionVersion): Promise<string | null>;
  /** Extrações deixadas em andamento por uma execução interrompida da mesma tarefa. */
  failInterrupted(taskId: string): Promise<void>;
  start(input: StartExtraction): Promise<string>;
  /**
   * Numa transação: grava o resultado, marca como substituída a extração anterior da mesma versão, conclui esta e
   * substitui a carga inicial da mesma oportunidade e escopo.
   */
  complete(id: string, version: ExtractionVersion, scope: { opportunityId: string; folder: string; scope: string },
    extraction: WorkbookExtraction, summary: ExtractionSummary): Promise<void>;
  fail(id: string, error: string): Promise<void>;
  /** Última extração da planilha (não substituída) do arquivo vigente do escopo. */
  latest(opportunityId: string, scope: string, fileId: string): Promise<ExtractionRecord | null>;
  latestCompletedId(opportunityId: string, scope: string, fileId: string): Promise<string | null>;
  findings(extractionId: string, limit: number): Promise<ExtractionFinding[]>;
  initialLoad(folder: string, scope: string): Promise<InitialLoadEntry[]>;
  history(opportunityId: string, scope: string): Promise<ExtractionHistoryEntry[]>;
}

export interface InitialLoadRepository {
  loadedAt(): Promise<Date | null>;
  load(base: BaseFile): Promise<InitialLoadResult>;
}

/** Leitura da planilha de custo (somente leitura) pelo mapa de extração. */
export interface WorkbookExtractor {
  mapVersion(): string;
  extract(absolutePath: string, folder: { client: string | null; code: string | null; category: string }): WorkbookExtraction;
}

export interface FileStat { size: number; modifiedAt: Date }
export interface FileStatReader { stat(absolutePath: string): Promise<FileStat> }

export const EXTRACTION_REPOSITORY = Symbol('EXTRACTION_REPOSITORY');
export const INITIAL_LOAD_REPOSITORY = Symbol('INITIAL_LOAD_REPOSITORY');
export const WORKBOOK_EXTRACTOR = Symbol('WORKBOOK_EXTRACTOR');
export const FILE_STAT_READER = Symbol('FILE_STAT_READER');
