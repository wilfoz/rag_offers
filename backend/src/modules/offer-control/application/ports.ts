import type { COMPARED_FIELDS, OfferControlRecord } from '../domain/offer-control-record.js';

export interface ParsedOfferControl {
  records: OfferControlRecord[];
  /** Campo → letra da coluna encontrada no cabeçalho. */
  columns: Record<string, string>;
  headerRow: number;
  repeatedHeaders: number[];
}

export interface OfferControlWorkbookReader {
  /** Lê a aba PROGRAMACIÓN; lança erro se a planilha não é o Controle de Ofertas. */
  read(content: Uint8Array, fileName: string): ParsedOfferControl;
}

export interface ReadFile { content: Uint8Array; size: number; modifiedAt: Date; sha256: string }

export interface OfferControlFiles {
  /** Arquivos do Controle de Ofertas numa pasta (nomes). */
  list(dir: string): string[];
  /** Lê o arquivo só para leitura; null se não existe ou não é arquivo. */
  read(path: string): ReadFile | null;
  stat(path: string): { size: number; modifiedAt: Date } | null;
}

export interface ImportMeta {
  fileName: string; filePath: string; fileSize: number; fileModifiedAt: Date; fileHash: string; nameDate: string | null;
  records: number; added: number; updated: number; unchanged: number; columns: Record<string, string>; repeatedHeaders: number[];
}

export interface StoredRecord extends OfferControlRecord { id: string; present: boolean }

export interface OfferControlRepository {
  /** Campos comparáveis dos registros já gravados, pela chave. */
  existing(): Promise<Map<string, Pick<OfferControlRecord, (typeof COMPARED_FIELDS)[number]>>>;
  /** Numa transação: grava a importação, insere ou atualiza os registros e marca os ausentes; devolve o id e os ausentes. */
  save(meta: ImportMeta, records: OfferControlRecord[]): Promise<{ importId: string; missing: number }>;
  imports(): Promise<unknown[]>;
  lastImport(): Promise<{ id: string; fileName: string; importedAt: Date; records: number } | null>;
  presentRecords(): Promise<StoredRecord[]>;
  record(id: string): Promise<StoredRecord | null>;
}

export const OFFER_CONTROL_REPOSITORY = Symbol('OFFER_CONTROL_REPOSITORY');
export const OFFER_CONTROL_READER = Symbol('OFFER_CONTROL_READER');
export const OFFER_CONTROL_FILES = Symbol('OFFER_CONTROL_FILES');
