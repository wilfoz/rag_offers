// Formato do mapa declarativo de extração (add-cost-workbook-extraction, tarefa 1.1).
// O mapa (maps/calculo-lt.json) diz, para cada aba, onde estão os rótulos e as colunas dos valores.
// Os rótulos são procurados na coluna indicada; o endereço esperado serve só como verificação:
// se o rótulo estiver em outra linha, o valor é lido pela posição do rótulo e a diferença é registrada.
import fs from 'node:fs';
import path from 'node:path';
import type { ExtractionCategory } from './model';

/** Um rótulo de referência dentro da aba. */
export interface Anchor {
  /** Texto (ou alternativas) com que a célula começa; sem acento, maiúscula ou espaço extra que importe. */
  label: string | string[];
  /** Coluna em que o rótulo é procurado (letra). Sem ela, qualquer coluna. */
  column?: string;
  /** Exige o texto inteiro, e não só o começo. */
  exact?: boolean;
  /** Linhas a somar à linha do rótulo (por exemplo, -2 para a linha de datas acima do título). */
  offset?: number;
  /** Procura só abaixo deste rótulo (por exemplo, o bloco CONSOLIDADO da aba BDI). */
  after?: Omit<Anchor, 'after' | 'offset'>;
  /** Endereço em que o rótulo costuma estar, para verificação (por exemplo "C57"). */
  address?: string;
}

export type ValueType = 'number' | 'text' | 'date';

/** Um valor único, ao lado de um rótulo. */
export interface FieldDefinition extends Anchor {
  key: string;
  /** Coluna do valor (letra). Sem ela, o primeiro valor à direita do rótulo, até 20 colunas. */
  valueColumn?: string;
  type?: ValueType;
  unit?: string;
  description?: string;
}

/** Linhas entre duas âncoras, uma por item (grupos de custo, atividades, itens do desembolso). */
export interface TableDefinition {
  key: string;
  start: Anchor;
  /** Última linha da tabela. Sem ela, até `maxRows` linhas ou o fim da área lida. */
  end?: Anchor;
  maxRows?: number;
  /** Coluna(s) do nome do item; vale a primeira preenchida. */
  labelColumn: string | string[];
  /** Campo → coluna (letra). */
  columns: Record<string, string>;
  /** Campos de texto (os demais são números). */
  textFields?: string[];
  /** Linhas que abrem uma seção (por exemplo SUMINISTROS, SERVICIOS). */
  sections?: { column: string; labels?: string[] };
  /** Rótulos de subtotal e de total (começo do texto). */
  subtotals?: string[];
  totals?: string[];
  /** Linha de grupo: a coluna indicada está vazia. O nível do grupo vem do código. */
  groups?: { emptyColumn: string; codeColumn?: string; topLevelCodes?: string[] };
  /** Séries mensais na mesma linha (desembolso): colunas a partir de `firstColumn` com número de mês no cabeçalho. */
  months?: MonthsDefinition;
}

/** Cabeçalho de meses: uma linha com o número do mês e outra com a data. */
export interface MonthsDefinition {
  /** Linha com os números dos meses (1, 2, 3…). */
  numbers?: Anchor;
  /** Linha com as datas (número de série do Excel). */
  dates: Anchor;
  firstColumn: string;
  /** Máximo de meses lidos. */
  maxMonths?: number;
}

/** Uma linha por LT, com o número da linha numa coluna (abas Datos, Torres, Conductores…). */
export interface LineTableDefinition {
  key: string;
  header: Anchor;
  /** Coluna com o número da linha (1, 2, 3…). As linhas são consecutivas a partir de 1. */
  lineColumn: string;
  /** Campo → coluna (letra), com nome fixo. */
  columns?: Record<string, string>;
  textFields?: string[];
  /** Colunas cujo nome está no cabeçalho (tipos de cabo, classes de acesso…). */
  namedColumns?: {
    from: string;
    to: string;
    /** Linha do nome, relativa ao cabeçalho. */
    nameRow: number;
    /** Linha do grupo (por exemplo ACERO, ALUMINIO, OPGW), relativa ao cabeçalho; vale o último grupo à esquerda. */
    groupRow?: number;
    prefix: string;
    unit?: string;
  }[];
}

/** Colunas por LT (ou por item nomeado) e linhas por rótulo (abas K, Precip, Travesias, Canteiros). */
export interface MatrixDefinition {
  key: string;
  header: Anchor;
  /** Como reconhecer as colunas no cabeçalho: pelo número da LT ou por um texto (nome do item). */
  columns: 'lineNumber' | 'text';
  fromColumn?: string;
  /** Coluna de resumo do projeto (aba K). */
  summaryColumn?: string;
  /** Campo → deslocamento a partir da coluna do cabeçalho. Sem ele, o valor está na própria coluna. */
  subColumns?: Record<string, number>;
  /** Linhas por rótulo. */
  rows?: (Anchor & { key: string })[];
  /** Linhas a uma distância fixa do cabeçalho. */
  fixedRows?: { key: string; offset: number }[];
  /** Lista de linhas consecutivas com um índice numérico (meses, travessias). */
  list?: { offset: number; indexColumn: string; labelColumn?: string };
  /** Coluna dos rótulos das linhas, para `rows`. */
  labelColumn?: string;
  type?: ValueType;
}

/** Blocos mensais (histograma): títulos numa coluna e itens abaixo de cada título. */
export interface MonthlySeriesDefinition {
  key: string;
  months: MonthsDefinition;
  titleColumn: string;
  labelColumn: string;
  codeColumn?: string;
  blocks: { key: string; title: string }[];
  unit: string;
  /** Série de total por mês: soma dos blocos indicados (ou, se eles não existirem, dos alternativos). */
  total?: { key: string; name: string; blocks: string[]; fallback?: string[] };
  /** Registra aviso quando o título do bloco existe, mas nenhum item tem quantidade. */
  warnEmptyBlocks?: boolean;
  /** Compara o bloco de pessoal indireto com a quantidade de cargos de outra aba (Indirectos). */
  checkIndirectStaff?: { sheet: string; header: Anchor; quantityColumn: string; block: string };
}

export type ExtractorName = 'schedule' | 'crews' | 'soils' | 'insulator_strings' | 'conditions';

export interface SheetDefinition {
  /** Nome da lista oficial; `{n}` nas séries por linha (CR{n}, S{n}…). */
  sheet: string;
  /** Grafias alternativas encontradas nas planilhas. */
  aliases?: string[];
  category: ExtractionCategory;
  description: string;
  /** Falta da aba torna a extração inútil (Datos, RT). As demais faltas são registradas e a extração segue. */
  required?: boolean;
  limits: { rows: number; cols: number };
  /** "stream": a aba é lida linha a linha, sem carregá-la inteira (DesEquipos). */
  read?: 'memory' | 'stream';
  fields?: FieldDefinition[];
  tables?: TableDefinition[];
  lineTables?: LineTableDefinition[];
  matrices?: MatrixDefinition[];
  monthlySeries?: MonthlySeriesDefinition[];
  extractor?: ExtractorName;
  params?: Record<string, unknown>;
}

export interface ExtractionMap {
  model: string;
  version: string;
  description: string;
  /** Séries por linha associadas a cada LT (CR, S, H, Risk, R, D). */
  series: string[];
  /** Máximo de linhas (LT ou trecho) por planilha. */
  maxLines: number;
  sheets: SheetDefinition[];
}

/** Nome da aba de uma série para a linha n: "CR{n}" → "CR3". */
export const seriesSheetName = (sheet: string, n: number): string => sheet.replace('{n}', String(n));
export const isSeriesSheet = (sheet: string): boolean => sheet.includes('{n}');

/** Verifica a coerência do mapa; devolve a lista de problemas (vazia quando o mapa está bom). */
export function validateExtractionMap(map: ExtractionMap): string[] {
  const errors: string[] = [];
  const letter = /^[A-Z]{1,3}$/;
  const address = /^[A-Z]{1,3}\d+$/;
  const seen = new Set<string>();
  const anchor = (where: string, a: Anchor | undefined) => {
    if (!a) return;
    if (!a.label || (Array.isArray(a.label) && !a.label.length)) errors.push(`${where}: âncora sem rótulo`);
    if (a.column && !letter.test(a.column)) errors.push(`${where}: coluna inválida ${a.column}`);
    if (a.address && !address.test(a.address)) errors.push(`${where}: endereço inválido ${a.address}`);
    if (a.after) anchor(`${where} (após)`, a.after);
  };
  const columns = (where: string, c: Record<string, string> | undefined) => {
    for (const [k, v] of Object.entries(c ?? {})) if (!letter.test(v)) errors.push(`${where}.${k}: coluna inválida ${v}`);
  };
  for (const s of map.sheets) {
    const id = s.sheet;
    if (seen.has(id)) errors.push(`aba repetida: ${id}`);
    seen.add(id);
    if (!s.limits || s.limits.rows <= 0 || s.limits.cols <= 0) errors.push(`${id}: limites inválidos`);
    const keys = new Set<string>();
    for (const f of s.fields ?? []) {
      if (keys.has(f.key)) errors.push(`${id}: campo repetido ${f.key}`);
      keys.add(f.key);
      anchor(`${id}.${f.key}`, f);
      if (f.valueColumn && !letter.test(f.valueColumn)) errors.push(`${id}.${f.key}: coluna do valor inválida ${f.valueColumn}`);
    }
    for (const t of s.tables ?? []) { anchor(`${id}.${t.key}.start`, t.start); anchor(`${id}.${t.key}.end`, t.end); columns(`${id}.${t.key}`, t.columns); }
    for (const t of s.lineTables ?? []) { anchor(`${id}.${t.key}`, t.header); columns(`${id}.${t.key}`, t.columns); }
    for (const t of s.matrices ?? []) { anchor(`${id}.${t.key}`, t.header); for (const r of t.rows ?? []) anchor(`${id}.${t.key}.${r.key}`, r); }
    for (const m of s.monthlySeries ?? []) anchor(`${id}.${m.key}.dates`, m.months.dates);
  }
  for (const s of map.series) if (!map.sheets.some((d) => d.sheet === `${s}{n}`)) errors.push(`série sem aba no mapa: ${s}{n}`);
  return errors;
}

/** Caminho do mapa versionado no pacote (maps/calculo-lt.json), a partir de src/extraction ou de dist/extraction. */
export const EXTRACTION_MAP_PATH = path.resolve(__dirname, '..', '..', 'maps', 'calculo-lt.json');

export function loadExtractionMap(mapPath: string = EXTRACTION_MAP_PATH): ExtractionMap {
  const map = JSON.parse(fs.readFileSync(mapPath, 'utf8')) as ExtractionMap;
  const errors = validateExtractionMap(map);
  if (errors.length) throw new Error(`Mapa de extração inválido (${mapPath}): ${errors.join('; ')}`);
  return map;
}
