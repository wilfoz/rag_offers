import type { AnalysisStatus } from './analysis-status.js';
import type { Reidi, SelectionRole } from './cost-study-selection.js';
import type { FileAnalysisStatus, FileState } from './file-path.js';
import type { OpportunityCategory } from './opportunity-folder.js';
import type { ScanError } from './inventory-diff.js';

/** Pasta raiz registrada; `removedAt` marca a pasta removida (dados guardados, fora das listas e do inventário). */
export interface RootFolder { id: string; path: string; name: string; readOnly: boolean; registeredAt: Date; removedAt: Date | null }

export interface InventoryRun {
  id: string; rootFolderId: string; taskId: string | null; status: 'running' | 'completed' | 'failed'; startedAt: Date; finishedAt: Date | null;
  opportunities: number; files: number; added: number; changed: number; unchanged: number; removed: number;
  outOfScope: number; cloudOnly: number; queued: number; errors: ScanError[]; error: string | null;
}

export interface CostStudySelectionSummary { scope: string; role: SelectionRole; reidi: Reidi | null; fileId: string; name: string; revision: string | null }

export interface Opportunity {
  id: string; folder: string; category: OpportunityCategory; code: string | null; projectType: string | null; client: string | null;
  project: string | null; rootFolderId: string; rootFolder: string; createdAt: Date;
  files: number;
  /** Documentos anexados à proposta e, entre eles, os analisáveis (fora os fora da análise e os só na nuvem). */
  attached: number; attachedAnalyzable: number;
  /** Contagens da análise, só dos documentos anexados (add-proposal-documents). */
  analyzed: number; pending: number; changedPending: number;
  outOfScope: number; cloudOnly: number;
  lastAnalysisAt: Date | null;
  /** Arquivos em análise agora (tarefa em execução). */
  running: number;
  /** Arquivos na fila de análise: tarefas pendentes ou em execução (add-analysis-progress). */
  queued: number;
  selections: CostStudySelectionSummary[];
  analysisStatus: AnalysisStatus;
  /** Versões da planilha de custo encontradas, somando os escopos. */
  costVersions: number;
}

export interface OpportunityFile {
  id: string; path: string; name: string; extension: string; size: number; modifiedAt: Date; section: string | null;
  deliveryDate: string | null; revision: string | null; state: FileState; analysisStatus: FileAnalysisStatus;
  analyzedAt: Date | null; removedAt: Date | null;
}

export interface CostVersion {
  id: string; path: string; name: string; size: number; modifiedAt: Date; revision: string | null;
  folder: string; superseded: boolean; reference: boolean;
}

export interface CostScope { scope: string; versions: CostVersion[]; selection: CostStudySelectionSummary[] }
