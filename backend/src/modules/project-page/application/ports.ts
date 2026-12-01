import type { DocumentField, FieldRun, ProjectData, WorkbookData } from '../domain/page-fields.js';

export interface ProjectPassage {
  chunkId: string; documentId: string; documentName: string; memberPath: string; fileId: string; path: string;
  locator: string; content: string; revision: string | null; deliveryDate: string | null;
}

export interface ProjectSourceReader {
  opportunity(id: string): Promise<ProjectData['opportunity'] | null>;
  /** Escopos da oportunidade: '' nas propostas; os lotes nos estudos de leilão. */
  scopes(opportunityId: string): Promise<string[]>;
  workbook(opportunityId: string, scope: string): Promise<WorkbookData | null>;
  firstDelivery(opportunityId: string, scope: string): Promise<ProjectData['firstDelivery']>;
  /** Arquivos a analisar (pendentes) da oportunidade. */
  pendingFiles(opportunityId: string): Promise<string[]>;
  /** Busca vetorial nos documentos do cliente, vigentes e sem duplicados, do escopo. */
  searchClientPassages(vector: number[], model: string, opportunityId: string, scope: string, limit: number): Promise<ProjectPassage[]>;
}

export interface FieldRunRecord extends FieldRun { id: string; opportunityId: string; scope: string; taskId: string | null; fields: number; found: number; rejected: number }

export interface ProjectFieldRepository {
  latestRun(opportunityId: string, scope: string): Promise<FieldRunRecord | null>;
  lastCompletedRun(opportunityId: string, scope: string): Promise<FieldRunRecord | null>;
  run(id: string): Promise<FieldRunRecord | null>;
  fields(runId: string): Promise<DocumentField[]>;
  createRun(opportunityId: string, scope: string): Promise<string>;
  setTask(runId: string, taskId: string): Promise<void>;
  start(runId: string): Promise<void>;
  saveField(runId: string, f: { key: string; found: boolean; value: string | null; reason: string | null; documentId: string | null; chunkId: string | null; locator: string | null; quote: string | null }): Promise<void>;
  finish(runId: string, counts: { fields: number; found: number; rejected: number }): Promise<void>;
  fail(runId: string, error: string): Promise<void>;
}

export const PROJECT_SOURCE_READER = Symbol('PROJECT_SOURCE_READER');
export const PROJECT_FIELD_REPOSITORY = Symbol('PROJECT_FIELD_REPOSITORY');

export const FILL_PROJECT_FIELDS_TASK = 'fill_project_fields';
export const fillFieldsTaskKey = (opportunityId: string, scope: string) => `fill_project_fields:${opportunityId}:${scope}`;
