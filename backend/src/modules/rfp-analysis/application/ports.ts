import type { Compliance, ComplianceOrigin, RequirementCategory, RiskResponsible, WorkbookFact } from '../domain/requirement.js';
import type { DeliveryDocument } from '../domain/delivery-comparison.js';

export interface OpportunityRef { id: string; folder: string; code: string | null; client: string | null; category: string }

/** Documento do cliente candidato à análise. */
export interface ClientDocument {
  id: string; fileId: string; memberPath: string; name: string; path: string; folders: string[]; subtype: string | null; extension: string;
  revision: string | null; deliveryDate: string | null; pages: number | null; chunkCount: number; language: string | null;
}

export interface DocumentChunk { id: string; documentId: string; position: number; locator: string; content: string }

/** Documento do cliente para a comparação entre remessas, com o arquivo para a origem. */
export interface DeliveryDocumentRef extends DeliveryDocument { fileId: string; path: string; memberPath: string; locatorHint?: string }

/** Leitura dos documentos e trechos da ingestão (somente leitura). */
export interface RfpSourceReader {
  opportunity(id: string): Promise<OpportunityRef | null>;
  /** Documentos do cliente vigentes, sem duplicados, com trechos, no escopo. */
  clientDocuments(opportunityId: string, scope: string): Promise<ClientDocument[]>;
  /** Todos os documentos do cliente do escopo (vigentes e anteriores, sem duplicados), para a comparação. */
  deliveryDocuments(opportunityId: string, scope: string): Promise<DeliveryDocumentRef[]>;
  chunks(documentIds: string[]): Promise<DocumentChunk[]>;
  /** Escopos com documentos do cliente ('' nas oportunidades comuns; o lote nos estudos de leilão). */
  scopes(opportunityId: string): Promise<{ scope: string; documents: number }[]>;
  /** Arquivo da planilha de uma extração, para a origem dos fatos. */
  costWorkbook(extractionId: string): Promise<{ fileId: string | null; fileName: string; path: string | null; revision: string | null } | null>;
}

export interface WorkbookFactsReader {
  /** Fatos da extração concluída da planilha vigente do escopo; null se não há vigente extraída. */
  current(opportunityId: string, scope: string): Promise<{ extractionId: string; fileName: string; facts: WorkbookFact[] } | null>;
}

export interface SourceRef { documentId: string | null; fileId: string | null; memberPath: string; documentName: string; chunkId: string | null; locator: string; quote: string }

export interface NewRequirement extends SourceRef {
  category: RequirementCategory; text: string; compliance: Compliance; complianceOrigin: ComplianceOrigin; suggestedCompliance: Compliance | null;
  justification: string | null; workbookFacts: WorkbookFact[]; confirmedAt: Date | null; note: string | null;
}

export interface NewRisk extends SourceRef { text: string; responsible: RiskResponsible; limit: string | null }

export type AnalysisStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface AnalysisRecord {
  id: string; opportunityId: string; scope: string; documentIds: string[]; costExtractionId: string | null; taskId: string | null;
  status: AnalysisStatus; requirements: number; risks: number; discarded: number; progress: Record<string, unknown>;
  createdAt: Date; startedAt: Date | null; finishedAt: Date | null; error: string | null;
}

export interface RequirementRecord extends NewRequirement { id: string; position: number; filePath: string | null; revision: string | null; deliveryDate: string | null }
export interface RiskRecord extends NewRisk { id: string; position: number; filePath: string | null; revision: string | null; deliveryDate: string | null }

export interface ConfirmationRecord { key: string; compliance: Compliance; confirmedAt: Date; note: string | null }

export interface RfpAnalysisRepository {
  create(a: { opportunityId: string; scope: string; documentIds: string[] }): Promise<string>;
  attachTask(id: string, taskId: string): Promise<void>;
  start(id: string, costExtractionId: string | null): Promise<void>;
  progress(id: string, progress: Record<string, unknown>): Promise<void>;
  complete(id: string, items: { requirements: NewRequirement[]; risks: NewRisk[]; discarded: number }): Promise<void>;
  fail(id: string, error: string): Promise<void>;
  get(id: string): Promise<AnalysisRecord | null>;
  latest(opportunityId: string, scope: string): Promise<AnalysisRecord | null>;
  items(id: string): Promise<{ requirements: RequirementRecord[]; risks: RiskRecord[] }>;
  /** Confirmações das análises anteriores do escopo, pela chave da exigência. */
  confirmations(opportunityId: string, scope: string): Promise<ConfirmationRecord[]>;
  confirm(requirementId: string, compliance: Compliance, note: string | null): Promise<RequirementRecord | null>;
}

export interface ChangeEffectRepository {
  effects(beforeId: string, afterId: string): Promise<Map<string, string>>;
  save(beforeId: string, afterId: string, effects: { key: string; effect: string }[]): Promise<void>;
}

export interface ExportFile { name: string; bytes: Uint8Array }
export interface OutputWriter {
  /** Grava um arquivo novo na pasta de destino (nunca sobrescreve) e devolve o caminho. */
  writeNew(baseName: string, extension: string, bytes: Uint8Array): Promise<string>;
}

export const RFP_SOURCE_READER = Symbol('RFP_SOURCE_READER');
export const WORKBOOK_FACTS_READER = Symbol('WORKBOOK_FACTS_READER');
export const RFP_ANALYSIS_REPOSITORY = Symbol('RFP_ANALYSIS_REPOSITORY');
export const CHANGE_EFFECT_REPOSITORY = Symbol('CHANGE_EFFECT_REPOSITORY');
export const OUTPUT_WRITER = Symbol('OUTPUT_WRITER');

export const ANALYZE_RFP_TASK = 'analyze_rfp';
export const SUGGEST_EFFECTS_TASK = 'suggest_change_effects';
export const rfpTaskKey = (opportunityId: string, scope: string) => `rfp:${opportunityId}:${scope}`;
export const effectsTaskKey = (opportunityId: string, scope: string, from: string, to: string) => `rfp-effects:${opportunityId}:${scope}:${from}:${to}`;
