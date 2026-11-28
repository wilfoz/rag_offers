/** Extração da planilha de custo vigente de um escopo. */
export const EXTRACTION_TASK = 'extract_cost_workbook';

export interface ExtractionPayload {
  opportunityId: string;
  scope: string;
  fileId: string;
  /** Refaz a extração mesmo quando a versão do arquivo e do mapa já foi extraída. */
  force?: boolean;
}

export const extractionTaskKey = (fileId: string | number) => `extraction:file:${fileId}`;
