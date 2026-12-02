import type { TransactionContext } from '../../../shared/database/unit-of-work.js';
import type { CostStudySelectionInput } from '../domain/cost-study-selection.js';
import type { CostStudySelectionSummary, InventoryRun, Opportunity, OpportunityFile, RootFolder } from '../domain/entities.js';
import type { FileAnalysisStatus, FileState, ParsedFilePath } from '../domain/file-path.js';
import type { KnownFile, ScanError, ScannedFile } from '../domain/inventory-diff.js';
import type { OpportunityCategory, ParsedOpportunityFolder } from '../domain/opportunity-folder.js';

export interface RootFolderOverview extends RootFolder { opportunities: number; lastInventory: InventoryRun | null }

export interface RootFolderRepository {
  insertIfAbsent(input: { path: string; name: string; readOnly: boolean }): Promise<{ rootFolder: RootFolder; created: boolean }>;
  get(id: string): Promise<RootFolder | null>;
  list(): Promise<RootFolderOverview[]>;
  /** Caminhos de todas as pastas raiz registradas. */
  paths(): Promise<string[]>;
}

export interface InventoryCounts {
  opportunities: number; files: number; added: number; changed: number; unchanged: number; removed: number;
  outOfScope: number; cloudOnly: number; queued: number; errors: ScanError[];
}

export interface InventoryRepository {
  start(rootFolderId: string, taskId: string | null): Promise<string>;
  complete(id: string, counts: InventoryCounts): Promise<void>;
  fail(id: string, error: string): Promise<void>;
  history(rootFolderId: string): Promise<InventoryRun[]>;
}

/** Oportunidade como gravada, sem os campos calculados (situação da análise e versões de custo). */
export type OpportunityRecord = Omit<Opportunity, 'analysisStatus' | 'costVersions'>;

export interface OpportunityRepository {
  upsert(rootFolderId: string, folder: string, parsed: ParsedOpportunityFolder): Promise<{ id: string; folder: string; category: OpportunityCategory }>;
  /** Marca como removidas as oportunidades da pasta raiz que não estão na lista; devolve as marcadas. */
  markRemovedExcept(rootFolderId: string, folders: string[]): Promise<{ id: string; folder: string }[]>;
  list(): Promise<OpportunityRecord[]>;
  get(id: string): Promise<OpportunityRecord | null>;
}

/** Arquivo novo a inserir, com as informações do caminho e a situação inicial. */
export interface NewFile extends ScannedFile { info: ParsedFilePath; analysisStatus: FileAnalysisStatus }

/** Mudanças de um inventário numa oportunidade, já decididas pelo caso de uso. */
export interface InventoryChange {
  inventoryId: string;
  opportunityId: string;
  added: NewFile[];
  unchangedIds: string[];
  /** Voltaram ou mudaram só de data (mesmo hash): ficam inalterados com a data nova. */
  confirmed: { id: string; modifiedAt: Date; hash: string | null }[];
  changed: { known: KnownFile; seen: ScannedFile; hash: string | null }[];
  removedIds: string[];
}

export interface SpreadsheetFile { id: string; opportunityId: string; path: string; name: string; extension: string; size: number; modifiedAt: Date; revision: string | null; state: FileState }

export interface LocatedFile { id: string; rootPath: string; folder: string; path: string; name: string; extension: string; state: FileState; size: number; modifiedAt: Date; hash: string | null }

export interface FileRepository {
  known(opportunityId: string): Promise<KnownFile[]>;
  /** Grava as mudanças; devolve os arquivos a encaminhar para análise (novos e alterados ainda por analisar). */
  applyInventoryChange(change: InventoryChange, tx: TransactionContext): Promise<{ toAnalyze: string[] }>;
  countByAnalysisStatus(rootFolderId: string): Promise<Record<FileAnalysisStatus, number>>;
  list(opportunityId: string, includeRemoved: boolean): Promise<OpportunityFile[]>;
  /** Planilhas (xlsm, xlsx, xls) presentes das oportunidades dadas. */
  spreadsheets(opportunityIds: string[]): Promise<SpreadsheetFile[]>;
  byIds(ids: string[]): Promise<SpreadsheetFile[]>;
  /** Caminhos dos arquivos presentes das oportunidades dadas. */
  paths(opportunityIds: string[]): Promise<{ opportunityId: string; path: string }[]>;
  locate(fileId: string): Promise<LocatedFile | null>;
}

export interface CostStudySelectionRepository {
  replace(opportunityId: string, input: CostStudySelectionInput): Promise<void>;
  list(opportunityId: string): Promise<CostStudySelectionSummary[]>;
}

/** Leitura das pastas, sem abrir o conteúdo dos arquivos. */
export interface FileScanner {
  /** Subpastas de primeiro nível. Lança erro se a pasta não pode ser lida. */
  listFolders(rootPath: string): Promise<string[]>;
  scan(dir: string): Promise<{ files: ScannedFile[]; errors: ScanError[] }>;
}

export interface FileHasher {
  /** SHA-256 do conteúdo; null se não puder ser lido. */
  sha256(absolutePath: string): Promise<string | null>;
}

export interface FolderProbe {
  /** Motivo da recusa de uma pasta raiz (não existe, não é pasta, sem leitura), ou null. */
  refusalReason(path: string): Promise<string | null>;
  isWritable(path: string): Promise<boolean>;
}

/** Leitura dos nomes das subpastas (navegação para registrar a pasta raiz); nunca escreve. */
export interface FolderLister {
  /** Caminho real (links resolvidos), ou null se a pasta não existe ou não pode ser lida. */
  realPath(path: string): Promise<string | null>;
  /** Nomes das subpastas (só pastas). */
  subfolders(path: string): Promise<string[]>;
}

export const FOLDER_LISTER = Symbol('FOLDER_LISTER');
/** Raiz de navegação: a pasta de propostas montada no servidor. */
export const BROWSE_ROOT = Symbol('BROWSE_ROOT');
export const ROOT_FOLDER_REPOSITORY = Symbol('ROOT_FOLDER_REPOSITORY');
export const INVENTORY_REPOSITORY = Symbol('INVENTORY_REPOSITORY');
export const OPPORTUNITY_REPOSITORY = Symbol('OPPORTUNITY_REPOSITORY');
export const FILE_REPOSITORY = Symbol('FILE_REPOSITORY');
export const COST_STUDY_SELECTION_REPOSITORY = Symbol('COST_STUDY_SELECTION_REPOSITORY');
export const FILE_SCANNER = Symbol('FILE_SCANNER');
export const FILE_HASHER = Symbol('FILE_HASHER');
export const FOLDER_PROBE = Symbol('FOLDER_PROBE');
