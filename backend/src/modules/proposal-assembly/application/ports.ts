import type { WorkbookRef } from '../../../shared/domain/value-source.js';
import type { FillInput, FillResult, FilledField, PriceSet } from '../domain/field-map.js';
import type { TemplateKind } from '../domain/template-marks.js';
import type { ClientModelKind, CostFact, FactSet, ModelRow, ValidSuggestion } from '../domain/client-model.js';

export interface DraftFile { kind: 'PT' | 'PC' | 'histogram' | 'prices' | 'schedule'; name: string }
export interface Change { key: string; label: string; line: number | null; kind: 'filled' | 'changed' | 'resolved' | 'pending'; before: string | null; after: string | null }

export interface ProposalDraft {
  id: string; opportunityId: string; scope: string; revision: number; status: 'draft' | 'approved'; folder: string; files: DraftFile[];
  fields: FilledField[]; leftovers: string[]; complementary: { fileId: string; path: string }[]; changes: Change[] | null;
  extractionId: string | null; createdAt: string; approvedAt: string | null;
}

export interface HistogramSheet { sheet: string; months: { number: number; date: string | null }[]; rows: { block: string; name: string; values: number[] }[] }

export interface AssemblySourceReader {
  /** Arquivos da seção "Proposta Entregue" do escopo. */
  deliveredProposal(opportunityId: string, scope: string): Promise<{ id: string; path: string }[]>;
  /** Planilhas com e sem REIDI do escopo, com a venda de cada linha e o total. */
  prices(opportunityId: string, scope: string): Promise<{ with: PriceSet | null; without: PriceSet | null; reason: { with: string | null; without: string | null } }>;
  /** Histogramas H{n} e HT da extração. */
  histogram(workbook: WorkbookRef): Promise<HistogramSheet[]>;
  /** Arquivos do inventário que podem ser indicados como complementares (analisados). */
  files(opportunityId: string, ids: string[]): Promise<{ fileId: string; path: string }[]>;
}

export interface ProposalDraftRepository {
  list(opportunityId: string, scope: string): Promise<ProposalDraft[]>;
  get(id: string): Promise<ProposalDraft | null>;
  save(d: Omit<ProposalDraft, 'id' | 'createdAt' | 'approvedAt' | 'status'>): Promise<ProposalDraft>;
  approve(id: string): Promise<ProposalDraft | null>;
}

/** Templates marcados (somente leitura). */
export interface TemplateStore { read(kind: TemplateKind): Promise<{ bytes: Uint8Array; name: string } | null> }

/** Pasta de saída: grava arquivos novos sem sobrescrever e lê os gerados. */
export interface ProposalFileStore {
  /** Nomes que já existem na subpasta. */
  existing(folder: string, names: string[]): Promise<string[]>;
  /** Grava todos ou nenhum (criação exclusiva). */
  writeAll(folder: string, files: { name: string; bytes: Uint8Array }[]): Promise<void>;
  read(folder: string, name: string): Promise<Uint8Array>;
}

// ---- Planilha de preços e cronograma no modelo do cliente (tarefa 3.5) ----

export interface ModelDocument { documentId: string; fileId: string; name: string; path: string; memberPath: string | null; deliveryDate: string | null; revision: string | null; kind: ClientModelKind | null }

export interface ClientModel {
  id: string; opportunityId: string; scope: string; kind: ClientModelKind; document: ModelDocument;
  status: 'chosen' | 'suggesting' | 'suggested' | 'failed'; taskId: string | null; error: string | null; chosenAt: string;
}

export interface Suggestion {
  id: string; modelId: string; sheet: string; cell: string; rowText: string | null; fact: CostFact; reason: string | null;
  status: 'suggested' | 'confirmed' | 'rejected'; decidedAt: string | null;
}

export interface ClientModelRepository {
  /** Planilhas vigentes dos documentos do cliente do escopo. */
  documents(opportunityId: string, scope: string): Promise<ModelDocument[]>;
  list(opportunityId: string, scope: string): Promise<ClientModel[]>;
  get(id: string): Promise<ClientModel | null>;
  /** Escolhe (ou troca) o modelo de um tipo; a troca apaga as sugestões do modelo anterior. */
  choose(opportunityId: string, scope: string, kind: ClientModelKind, documentId: string): Promise<ClientModel>;
  setStatus(id: string, status: ClientModel['status'], extra?: { taskId?: string; error?: string | null }): Promise<void>;
  /** Troca as sugestões ainda não decididas pelas novas; as decididas ficam. */
  replaceSuggestions(id: string, list: ValidSuggestion[]): Promise<number>;
  suggestions(modelId: string): Promise<Suggestion[]>;
  decide(suggestionId: string, status: 'confirmed' | 'rejected' | 'suggested'): Promise<Suggestion | null>;
}

/** Leitura do modelo original (somente leitura) e gravação dos valores numa cópia em memória. */
export interface ClientWorkbookFiles {
  read(document: ModelDocument): Promise<Uint8Array>;
  rows(bytes: Uint8Array): { rows: ModelRow[]; truncated: string | null };
  write(bytes: Uint8Array, cells: { sheet: string; cell: string; value: number }[]): Uint8Array;
}

/** Linhas, grupos de custo, atividades e cronograma de uma extração, para os fatos. */
export interface CostFactReader { set(ref: WorkbookRef, tag: FactSet['tag'], label: string): Promise<FactSet> }

export const SUGGEST_PRICE_MAPPING_TASK = 'suggest_price_mapping';
export const CLIENT_MODEL_REPOSITORY = Symbol('CLIENT_MODEL_REPOSITORY');
export const CLIENT_WORKBOOK_FILES = Symbol('CLIENT_WORKBOOK_FILES');
export const COST_FACT_READER = Symbol('COST_FACT_READER');

/** Preenche um template marcado com os campos e lista o que ficou pendente. */
export interface TemplateFiller { fill(bytes: Uint8Array, input: FillInput): FillResult }

export const TEMPLATE_FILLER = Symbol('TEMPLATE_FILLER');
export const ASSEMBLY_SOURCE_READER = Symbol('ASSEMBLY_SOURCE_READER');
export const PROPOSAL_DRAFT_REPOSITORY = Symbol('PROPOSAL_DRAFT_REPOSITORY');
export const TEMPLATE_STORE = Symbol('TEMPLATE_STORE');
export const PROPOSAL_FILE_STORE = Symbol('PROPOSAL_FILE_STORE');
