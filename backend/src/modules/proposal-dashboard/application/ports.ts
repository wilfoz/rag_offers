import type { WorkbookRef } from '../../../shared/domain/value-source.js';
import type { DashboardData } from '../domain/dashboard.js';

export interface DashboardSourceReader {
  opportunity(id: string): Promise<{ id: string; folder: string; category: string } | null>;
  /** Escopos da oportunidade: '' nas propostas; os lotes nos estudos de leilão. */
  scopes(opportunityId: string): Promise<string[]>;
  /** Extração concluída da planilha vigente do escopo. */
  workbook(opportunityId: string, scope: string): Promise<WorkbookRef | null>;
  data(workbook: WorkbookRef): Promise<DashboardData & { reidi: { value: string; source: string } | null; fileModifiedAt: string | null }>;
}

export const DASHBOARD_SOURCE_READER = Symbol('DASHBOARD_SOURCE_READER');
