// Resultado da extração de uma planilha de custo. Todo valor leva a sua origem ("Aba!D42") e, quando a
// célula tem erro de fórmula, o valor fica nulo e o tipo do erro é registrado (nunca vira zero).

export type ExtractedValue = number | string | null;

export type ExtractionCategory = 'identification' | 'lines' | 'summary' | 'services' | 'schedule' | 'histogram' | 'disbursement'
  | 'financial' | 'crews' | 'engineering' | 'risks';

export type FindingKind =
  | 'formula_error'           // célula mapeada com #REF!, #N/A…
  | 'missing_sheet'           // aba prevista no mapa que não existe na planilha
  | 'sheet_by_alias'          // aba encontrada por uma grafia alternativa
  | 'missing_label'           // rótulo do mapa não encontrado na aba
  | 'position_mismatch'       // rótulo encontrado em outro endereço (valor lido pela posição do rótulo)
  | 'length_mismatch'         // extensão de R{n} diferente da extensão de Datos
  | 'identification_mismatch' // cliente de Info&Cond diferente do cliente da pasta
  | 'warning';

export interface Finding {
  kind: FindingKind;
  sheet: string | null;
  cell?: string;
  detail: string;
  expected?: string;
  found?: string;
}

/** Um valor único (campo de uma aba, coeficiente de K por linha…). */
export interface Indicator {
  category: ExtractionCategory;
  /** Aba como na lista oficial ("R{n}" vira "R2"; "Condutores" fica "Condutores"). */
  sheet: string;
  line: number | null;
  group: string;
  key: string;
  value: ExtractedValue;
  unit?: string;
  source: string | null;
  error?: string;
}

/** Uma linha de tabela (grupo de custo de RT/R{n}, atividade de S{n}, item do desembolso de DT/D{n}). */
export interface TableRow {
  category: ExtractionCategory;
  sheet: string;
  line: number | null;
  table: string;
  order: number;
  section: string | null;
  kind: 'item' | 'group' | 'subtotal' | 'total' | 'section';
  name: string;
  /** Grupos acima do item (S{n}: grupo de nível 1 e subgrupos pelo código). */
  group: string | null;
  subgroup: string | null;
  values: Record<string, ExtractedValue>;
  source: Record<string, string>;
  errors?: Record<string, string>;
  /** Frações mensais (desembolso), com o número do mês e a data da planilha. */
  months?: MonthlyValue[];
  /** Intervalo de origem das frações mensais ("DT!M43:CH43"). */
  monthsSource?: string;
}

export interface MonthlyValue { number: number | null; date: string | null; value: number | null; error?: string }

export interface TransmissionLine {
  number: number;
  voltageKv: number | null;
  name: string;
  /** Extensão oficial: a de R{n}; sem ela, a de Datos (decisão de 28/11/2026). */
  lengthKm: number | null;
  /** Extensão da aba Datos, para conferência. */
  datosLengthKm: number | null;
  /** Aba de onde veio a extensão oficial (R{n} ou Datos). */
  lengthSource: string | null;
  states: { state: string; share: number | null }[];
  /** Abas da série de cada linha (CR → CR1…), null quando a aba não existe. */
  sheets: Record<string, string | null>;
  source: Record<string, string>;
}

export interface ScheduleActivity {
  sheet: string;
  line: number;
  order: number;
  section: string;
  group: string;
  subgroup: string;
  name: string;
  unit: string;
  quantity: number;
  crews: number;
  startMonth: number | null;
  endMonth: number | null;
  source: Record<string, string>;
}

export interface HistogramSeries {
  sheet: string;
  line: number | null;
  block: string;
  order: number;
  code: string | null;
  name: string;
  unit: string;
  months: MonthlyValue[];
  /** Intervalo de origem da série ("HT!D7:BK7"); o mês i está na coluna inicial + i. */
  source: string;
  nameSource: string;
}

export interface CrewItem {
  kind: 'labor' | 'equipment' | 'fixed_cost';
  order: number;
  code: number | null;
  name: string;
  quantity: number | null;
  values: Record<string, ExtractedValue>;
  source: Record<string, string>;
  errors?: Record<string, string>;
}

export interface Crew {
  number: number;
  description: string;
  people: number;
  roles: number;
  source: Record<string, string>;
  items: CrewItem[];
}

export interface TechnicalDatum {
  sheet: string;
  line: number | null;
  group: string;
  key: string;
  value: ExtractedValue;
  unit?: string;
  source: string | null;
  error?: string;
}

export interface SheetSummary {
  expected: string[];
  read: string[];
  missing: string[];
  byAlias: { official: string; actual: string }[];
}

export interface WorkbookExtraction {
  map: { model: string; version: string };
  sheetCount: number;
  /** Modo de cálculo gravado no arquivo; "manual" indica risco de valores defasados. */
  calcMode: string | null;
  lines: TransmissionLine[];
  fields: Indicator[];
  rows: TableRow[];
  schedule: ScheduleActivity[];
  histogram: HistogramSeries[];
  crews: Crew[];
  technicalData: TechnicalDatum[];
  sheets: SheetSummary;
  findings: Finding[];
  durationMs: number;
}
