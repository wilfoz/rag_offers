import type { TransactionContext } from '../../../shared/application/unit-of-work.port.js';
import type { ShortcutTarget } from '../domain/browse-locations.js';
import type { CostStudySelectionInput } from '../domain/cost-study-selection.js';
import type { CostStudySelectionSummary, InventoryRun, Opportunity, OpportunityFile, RootFolder } from '../domain/entities.js';
import type { FileAnalysisStatus, FileState, ParsedFilePath } from '../domain/file-path.js';
import type { KnownFile, ScanError, ScannedFile } from '../domain/inventory-diff.js';
import type { OpportunityCategory, ParsedOpportunityFolder } from '../domain/opportunity-folder.js';
import type { AttachmentFacts } from '../domain/proposal-document.js';

export interface RootFolderOverview extends RootFolder { opportunities: number; lastInventory: InventoryRun | null }

export interface RootFolderRepository {
  insertIfAbsent(input: { path: string; name: string; readOnly: boolean }): Promise<{ rootFolder: RootFolder; created: boolean }>;
  get(id: string): Promise<RootFolder | null>;
  /** Todas as pastas raiz, ativas e removidas. */
  list(): Promise<RootFolderOverview[]>;
  /** Caminhos das pastas raiz ativas. */
  paths(): Promise<string[]>;
  /**
   * Remove (desativa) a pasta e marca as oportunidades ativas dela como removidas. Devolve os arquivos da pasta, para
   * cancelar as análises pendentes. Repetir não muda nada.
   */
  deactivate(id: string, tx: TransactionContext): Promise<{ fileIds: string[] }>;
  /** Reativa a pasta; o inventário seguinte traz de volta as oportunidades encontradas. */
  reactivate(id: string, tx?: TransactionContext): Promise<void>;
  /** Trava a linha da pasta até o fim da transação e diz se ela está ativa (inventário contra remoção simultânea). */
  lockActive(id: string, tx: TransactionContext): Promise<boolean>;
  /** Apaga a pasta e, em cascata, todos os dados gerados para ela. Devolve os arquivos, para cancelar análises pendentes. */
  purge(id: string, tx: TransactionContext): Promise<{ fileIds: string[] }>;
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
  /**
   * Grava as mudanças; devolve os arquivos a encaminhar para análise: os alterados ainda por analisar que estão anexados à
   * proposta. Arquivo novo nunca está anexado e fica a analisar (add-proposal-documents).
   */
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

/** Arquivo da oportunidade com o que é preciso para a situação do anexo (add-proposal-documents). */
export interface AttachmentRecord extends AttachmentFacts {
  fileId: string; path: string; name: string; section: string | null; revision: string | null; deliveryDate: string | null;
  size: number; hash: string | null; analyzedHash: string | null;
  /** Anexo à proposta, quando houver. */
  attachedAt: Date | null; origin: 'user' | 'migration' | null;
}

/** Outra oportunidade (ativa) em que o mesmo conteúdo já foi analisado. */
export interface AnalyzedElsewhere { hash: string; opportunityId: string; folder: string }

export interface ProposalDocumentRepository {
  /** Arquivos da oportunidade com a situação da análise; `fileIds` restringe, `attachedOnly` só os anexados. */
  records(opportunityId: string, options?: { fileIds?: string[]; attachedOnly?: boolean }): Promise<AttachmentRecord[]>;
  /** Oportunidade de cada arquivo dado (para recusar arquivo de outra oportunidade). */
  owners(fileIds: string[]): Promise<Map<string, string>>;
  /** Caminho de um arquivo analisado da oportunidade com o mesmo conteúdo, fora o próprio. */
  sameContent(opportunityId: string, hash: string, exceptFileId: string): Promise<string | null>;
  /** Outras oportunidades ativas com arquivo analisado do mesmo conteúdo. */
  analyzedElsewhere(opportunityId: string, hashes: string[]): Promise<AnalyzedElsewhere[]>;
  /** Grava o hash do conteúdo atual do arquivo (conferido no anexo). */
  saveHash(fileId: string, hash: string): Promise<void>;
  /** Anexa (repetir não muda nada); devolve os que foram anexados agora. */
  attach(opportunityId: string, fileIds: string[], tx: TransactionContext): Promise<string[]>;
  /** Retira o anexo; false se o arquivo não estava anexado. */
  detach(opportunityId: string, fileId: string, tx: TransactionContext): Promise<boolean>;
}

/** Planilha-modelo da pasta de templates (`TEMPLATES_DIR/planilhas`). */
export interface CostTemplateFile { name: string; size: number; modifiedAt: Date }
export interface CostTemplateChoice { scope: string; fileName: string; selectedAt: Date }

export interface CostTemplateRepository {
  list(opportunityId: string): Promise<CostTemplateChoice[]>;
  save(opportunityId: string, scope: string, fileName: string): Promise<void>;
  remove(opportunityId: string, scope: string): Promise<boolean>;
}

/** Leitura da pasta das planilhas-modelo; nunca escreve. */
export interface CostTemplateSource {
  /** Planilhas XLSX e XLSM da pasta; pasta ausente devolve lista vazia. */
  list(): Promise<CostTemplateFile[]>;
  /** Pasta onde os modelos devem ser colocados. */
  readonly folder: string;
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

/** Leitura das pastas para a navegação do registro de pasta raiz; nunca escreve. */
export interface FolderLister {
  /** Caminho real (links resolvidos), ou null se a pasta não existe ou não pode ser lida. */
  realPath(path: string): Promise<string | null>;
  /** Nomes das subpastas e dos arquivos de atalho (".lnk") da pasta. */
  entries(path: string): Promise<{ folders: string[]; links: string[] }>;
  /** Unidades do computador que existem (C:\, G:\); fora do Windows, "/". */
  drives(): Promise<string[]>;
  /** Destinos de atalhos do Google Drive na unidade (<unidade>\.shortcut-targets-by-id\<id>\<nome>). */
  shortcutTargets(driveRoot: string): Promise<ShortcutTarget[]>;
}

export const FOLDER_LISTER = Symbol('FOLDER_LISTER');
/** Locais de navegação configurados (BROWSE_ROOTS, string[]); vazio usa as unidades do computador. */
export const BROWSE_ROOTS = Symbol('BROWSE_ROOTS');
/** Pastas do sistema ({ outputDir, templatesDir }) que uma pasta raiz não pode conter. */
export const SYSTEM_FOLDERS = Symbol('SYSTEM_FOLDERS');
export interface SystemFolders { outputDir: string; templatesDir: string }
export const ROOT_FOLDER_REPOSITORY = Symbol('ROOT_FOLDER_REPOSITORY');
export const INVENTORY_REPOSITORY = Symbol('INVENTORY_REPOSITORY');
export const OPPORTUNITY_REPOSITORY = Symbol('OPPORTUNITY_REPOSITORY');
export const FILE_REPOSITORY = Symbol('FILE_REPOSITORY');
export const COST_STUDY_SELECTION_REPOSITORY = Symbol('COST_STUDY_SELECTION_REPOSITORY');
export const FILE_SCANNER = Symbol('FILE_SCANNER');
export const FILE_HASHER = Symbol('FILE_HASHER');
export const PROPOSAL_DOCUMENT_REPOSITORY = Symbol('PROPOSAL_DOCUMENT_REPOSITORY');
export const COST_TEMPLATE_REPOSITORY = Symbol('COST_TEMPLATE_REPOSITORY');
export const COST_TEMPLATE_SOURCE = Symbol('COST_TEMPLATE_SOURCE');
/** Ajustes do anexo ({ hashBudgetMs }): tempo máximo, por pedido, para conferir o conteúdo dos arquivos anexados. */
export const PROPOSAL_DOCUMENT_SETTINGS = Symbol('PROPOSAL_DOCUMENT_SETTINGS');
export interface ProposalDocumentSettings { hashBudgetMs: number }
export const FOLDER_PROBE = Symbol('FOLDER_PROBE');
