import type { WorkbookRef } from '../../../shared/domain/value-source.js';
import type { FormData, FormId, FormValue } from '../domain/form-map.js';
import type { RiskCandidate, ValidProposal } from '../domain/form-risks.js';

export interface FormRisk { id: string; position: number; topic: string; summary: string; sources: Omit<RiskCandidate, 'detail'>[]; discarded: boolean }

export interface FormRiskRun {
  id: string; opportunityId: string; scope: string; status: 'queued' | 'running' | 'completed' | 'failed'; taskId: string | null;
  rfpAnalysisId: string | null; extractionId: string | null; candidates: number | null; dropped: number | null; error: string | null;
  createdAt: string; finishedAt: string | null;
}

export interface GeneratedForm {
  id: string; opportunityId: string; scope: string; form: FormId; folder: string; fileName: string;
  fields: (FormValue & { status: 'filled' | 'pending' })[]; manual: string[]; riskRunId: string | null; risks: number; createdAt: string;
}

export interface FormSourceReader {
  /** Venda "TOTAL EPC" de RT e margem bruta da aba BDI da extração. */
  economics(workbook: WorkbookRef): Promise<FormData['economics']>;
  /** Riscos da última análise do RFP concluída do escopo e linhas das abas Risk{n} da planilha vigente. */
  riskCandidates(opportunityId: string, scope: string, workbook: WorkbookRef | null): Promise<{ candidates: RiskCandidate[]; rfpAnalysisId: string | null }>;
}

export interface FormRiskRepository {
  createRun(opportunityId: string, scope: string): Promise<string>;
  setTask(runId: string, taskId: string): Promise<void>;
  run(runId: string): Promise<FormRiskRun | null>;
  latestRun(opportunityId: string, scope: string): Promise<FormRiskRun | null>;
  start(runId: string): Promise<void>;
  finish(runId: string, v: { rfpAnalysisId: string | null; extractionId: string | null; candidates: number; dropped: number; proposals: ValidProposal[] }): Promise<void>;
  fail(runId: string, error: string): Promise<void>;
  risks(runId: string): Promise<FormRisk[]>;
  setDiscarded(riskId: string, discarded: boolean): Promise<FormRisk | null>;
}

export interface FormRepository {
  save(f: Omit<GeneratedForm, 'id' | 'createdAt'>): Promise<GeneratedForm>;
  list(opportunityId: string, scope: string): Promise<GeneratedForm[]>;
  get(id: string): Promise<GeneratedForm | null>;
}

/** Fichas em branco em templates/fichas (somente leitura). */
export interface FormTemplateStore { read(form: FormId): Promise<{ bytes: Uint8Array; name: string } | null> }

/** Preenche a ficha em branco. */
export interface FormFiller {
  fill(bytes: Uint8Array, form: FormId, values: Map<string, FormValue>, risks: { topic: string; summary: string; refs: string[] }[]): {
    bytes: Uint8Array; fields: GeneratedForm['fields']; manual: string[]; unmatched: string[]; risks: number;
  };
}

export const PROPOSE_FORM_RISKS_TASK = 'propose_form_risks';
export const FORM_SOURCE_READER = Symbol('FORM_SOURCE_READER');
export const FORM_RISK_REPOSITORY = Symbol('FORM_RISK_REPOSITORY');
export const FORM_REPOSITORY = Symbol('FORM_REPOSITORY');
export const FORM_TEMPLATE_STORE = Symbol('FORM_TEMPLATE_STORE');
export const FORM_FILLER = Symbol('FORM_FILLER');
export const FORM_OUTPUT_STORE = Symbol('FORM_OUTPUT_STORE');
