/**
 * Origem de um valor apresentado (app-shell, "Painel de origem"). Todo valor da interface
 * aponta para uma destas origens; sem origem, o valor aparece como pendente.
 */

export interface SourceFile {
  /** Identificador do arquivo no inventário; com ele, o painel oferece "Abrir arquivo". */
  id?: string;
  /** Caminho mostrado ao usuário (relativo à pasta da oportunidade). */
  path: string;
}

interface SourceBase {
  title: string;
  value: string;
  /** Data da extração (ISO), para o rodapé "extraído em". */
  extractedAt?: string | null;
}

/** Valor da planilha de custo: arquivo, aba, célula e revisão. */
export interface WorkbookSource extends SourceBase {
  kind: 'workbook';
  file: SourceFile;
  sheet: string;
  cell: string;
  revision: string;
}

/** Valor de documento: arquivo, seção ou cláusula, remessa ou revisão e o trecho citado. */
export interface DocumentSource extends SourceBase {
  kind: 'document';
  file: SourceFile;
  location: string;
  delivery?: string | null;
  excerpt?: string | null;
}

/** Termo de um indicador calculado: o valor e a sua própria origem. */
export interface CalculationTerm {
  name: string;
  value: string;
  source: Source;
}

/** Indicador calculado: a fórmula e cada termo com valor e origem. */
export interface CalculatedSource extends SourceBase {
  kind: 'calculated';
  formula: string;
  terms: CalculationTerm[];
}

/** Valor de API externa: fonte, ponto consultado e período. */
export interface ApiSource extends SourceBase {
  kind: 'api';
  provider: string;
  point: string;
  period: string;
}

export type Source = WorkbookSource | DocumentSource | CalculatedSource | ApiSource;

export const SOURCE_KIND_LABEL: Record<Source['kind'], string> = {
  workbook: 'Planilha de custo',
  document: 'Documento',
  calculated: 'Indicador calculado',
  api: 'API externa',
};

/** Resumo de uma linha da origem de um termo ("arquivo · aba!célula"). */
export function sourceSummary(s: Source): string {
  switch (s.kind) {
    case 'workbook': return `${s.file.path} · ${s.sheet}!${s.cell}`;
    case 'document': return `${s.file.path} · ${s.location}`;
    case 'calculated': return s.formula;
    case 'api': return `${s.provider} · ${s.point}`;
  }
}
