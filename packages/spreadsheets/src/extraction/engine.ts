// Primitivas que aplicam o mapa a uma aba (tarefa 2.3 e 2.4): busca por rótulo com verificação do endereço
// esperado, leitura de valores com origem e registro de erros de fórmula sem convertê-los em zero.
import { cellAddress, columnNumber, normalizeLabel, parseCellAddress, serialToIsoDate, type Cell, type Sheet } from './reader';
import type {
  Anchor, FieldDefinition, LineTableDefinition, MatrixDefinition, MonthlySeriesDefinition, MonthsDefinition, TableDefinition, ValueType,
} from './extraction-map';
import type { ExtractedValue, ExtractionCategory, Finding, HistogramSeries, Indicator, MonthlyValue, TableRow } from './model';

/** Valor lido de uma célula mapeada, com a origem ("Aba!D42") e o erro de fórmula, quando houver. */
export interface CellRead { value: ExtractedValue; source: string; error?: string; empty: boolean }

/** Contexto de uma aba em extração: a aba lida, o nome oficial e o registro de ocorrências. */
export class ExtractionContext {
  private readonly seenErrors = new Set<string>();

  constructor(
    readonly sheet: Sheet,
    /** Nome oficial (lista do levantamento; série já com o número). */
    readonly official: string,
    readonly category: ExtractionCategory,
    readonly line: number | null,
    readonly findings: Finding[],
  ) {}

  get actual(): string { return this.sheet.name; }
  ref(r: number, c: number): string { return `${this.actual}!${cellAddress(r, c)}`; }
  range(r0: number, c0: number, r1: number, c1: number): string { return `${this.actual}!${cellAddress(r0, c0)}:${cellAddress(r1, c1)}`; }

  addFinding(f: Omit<Finding, 'sheet'>): void { this.findings.push({ sheet: this.actual, ...f }); }

  /** Lê uma célula mapeada. Erro de fórmula: valor nulo, erro registrado (uma vez por célula). */
  read(r: number, c: number, type: ValueType = 'number'): CellRead {
    const x = this.sheet.cell(r, c);
    const source = this.ref(r, c);
    if (!x) return { value: null, source, empty: true };
    if (x.error) {
      if (!this.seenErrors.has(source)) {
        this.seenErrors.add(source);
        this.addFinding({ kind: 'formula_error', cell: cellAddress(r, c), detail: `${x.error} gravado como indisponível`, found: x.error });
      }
      return { value: null, source, error: x.error, empty: false };
    }
    if (type === 'text') return { value: typeof x.v === 'string' ? x.v.replace(/\s+/g, ' ').trim() : String(x.v), source, empty: false };
    if (type === 'date') return { value: serialToIsoDate(x.v) ?? (typeof x.v === 'string' ? x.v.trim() : null), source, empty: false };
    if (typeof x.v === 'number' && Number.isFinite(x.v)) return { value: x.v, source, empty: false };
    if (typeof x.v === 'boolean') return { value: x.v ? 1 : 0, source, empty: false };
    // Texto onde se esperava número: guarda o texto (por exemplo "Suministra cliente"), sem convertê-lo.
    const t = String(x.v).replace(/\s+/g, ' ').trim();
    return { value: t || null, source, empty: !t };
  }

  /**
   * Localiza a âncora pelo rótulo. Quando o mapa traz o endereço esperado e o rótulo está em outro lugar,
   * registra a diferença e segue com a posição encontrada. Rótulo ausente: registra e devolve null.
   */
  locate(a: Anchor, options: { fromRow?: number; toRow?: number; reportMissing?: boolean; context?: string } = {}): { r: number; c: number; cell: Cell } | null {
    let fromRow = options.fromRow;
    if (a.after) {
      const after = this.sheet.find(a.after.label, { column: a.after.column ? columnNumber(a.after.column) : undefined, exact: a.after.exact });
      if (after) fromRow = Math.max(fromRow ?? 0, after.r);
    }
    const x = this.sheet.find(a.label, { column: a.column ? columnNumber(a.column) : undefined, exact: a.exact, fromRow, toRow: options.toRow });
    const label = Array.isArray(a.label) ? a.label[0] : a.label;
    if (!x) {
      if (options.reportMissing !== false) {
        this.addFinding({ kind: 'missing_label', detail: `Rótulo "${label}" não encontrado${options.context ? ` (${options.context})` : ''}`, expected: a.address });
      }
      return null;
    }
    if (a.address) {
      const e = parseCellAddress(a.address);
      if (e.r !== x.r || e.c !== x.c) {
        this.addFinding({
          kind: 'position_mismatch', cell: cellAddress(x.r, x.c),
          detail: `Rótulo "${label}" em ${cellAddress(x.r, x.c)}, esperado em ${a.address}; valor lido pela posição do rótulo`,
          expected: a.address, found: cellAddress(x.r, x.c),
        });
      }
    }
    return { r: x.r + (a.offset ?? 0), c: x.c, cell: x };
  }

  indicator(key: string, group: string, value: { value: ExtractedValue; source: string | null; error?: string }, unit?: string, line: number | null = this.line): Indicator {
    return { category: this.category, sheet: this.official, line, group, key, value: value.value, source: value.source, ...(unit ? { unit } : {}), ...(value.error ? { error: value.error } : {}) };
  }
}

const col = (letter: string) => columnNumber(letter);
const isInteger = (v: unknown, min = 1, max = 99): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/* ---------- campos ---------- */

export function readFields(ctx: ExtractionContext, fields: FieldDefinition[]): Indicator[] {
  const out: Indicator[] = [];
  for (const d of fields) {
    const p = ctx.locate(d, { context: d.key });
    if (!p) { out.push(ctx.indicator(d.key, 'fields', { value: null, source: null }, d.unit)); continue; }
    let value: { value: ExtractedValue; source: string | null; error?: string } | null = null;
    if (d.valueColumn) value = ctx.read(p.r, col(d.valueColumn), d.type);
    else {
      // Primeiro valor à direita do rótulo.
      for (let c = p.c + 1; c <= p.c + 20; c++) {
        const x = ctx.read(p.r, c, d.type);
        if (!x.empty) { value = x; break; }
      }
      value ??= { value: null, source: ctx.ref(p.r, p.c + 1) };
    }
    out.push(ctx.indicator(d.key, 'fields', value, d.unit));
  }
  return out;
}

/* ---------- meses ---------- */

export interface MonthsHeader { columns: number[]; numbers: (number | null)[]; dates: (string | null)[] }

/** Colunas de meses: a partir da coluna inicial, enquanto a linha de datas tiver data (ou a de números, número). */
export function readMonthsHeader(ctx: ExtractionContext, d: MonthsDefinition): MonthsHeader | null {
  const pd = ctx.locate(d.dates, { context: 'linha de datas dos meses' });
  if (!pd) return null;
  const pn = d.numbers ? ctx.locate(d.numbers, { reportMissing: false }) : null;
  const c0 = col(d.firstColumn);
  const max = d.maxMonths ?? 120;
  const out: MonthsHeader = { columns: [], numbers: [], dates: [] };
  for (let i = 0; i < max; i++) {
    const c = c0 + i;
    const date = serialToIsoDate(ctx.sheet.value(pd.r, c));
    const num = pn ? ctx.sheet.number(pn.r, c) : null;
    if (!date && num == null) break;
    out.columns.push(c); out.dates.push(date); out.numbers.push(num ?? i + 1);
  }
  return out.columns.length ? out : null;
}

function readMonths(ctx: ExtractionContext, r: number, header: MonthsHeader): { months: MonthlyValue[]; source: string } {
  const months = header.columns.map((c, i): MonthlyValue => {
    const x = ctx.sheet.cell(r, c);
    const base = { number: header.numbers[i], date: header.dates[i] };
    if (!x) return { ...base, value: null };
    if (x.error) { ctx.read(r, c); return { ...base, value: null, error: x.error }; }
    return { ...base, value: typeof x.v === 'number' && Number.isFinite(x.v) ? x.v : null };
  });
  return { months, source: ctx.range(r, header.columns[0], r, header.columns[header.columns.length - 1]) };
}

/* ---------- tabelas ---------- */

const startsWithAny = (t: string, prefixes: string[] | undefined) => !!prefixes?.some((p) => normalizeLabel(t).startsWith(normalizeLabel(p)));

/** Profundidade do código hierárquico: "COD" ou "4" → 1; "6.1." → 2; "6.1.1." → 3. */
const codeDepth = (code: string): number => {
  const parts = code.match(/\d+/g);
  return parts && code.includes('.') ? parts.length : 1;
};

export function readTable(ctx: ExtractionContext, d: TableDefinition): TableRow[] {
  const start = ctx.locate(d.start, { context: `início da tabela ${d.key}` });
  if (!start) return [];
  let endRow = d.maxRows ? start.r + d.maxRows - 1 : ctx.sheet.maxRow;
  if (d.end) {
    const f = ctx.locate(d.end, { fromRow: start.r + 1, context: `fim da tabela ${d.key}` });
    if (f) endRow = f.r;
  }
  const labelCols = (Array.isArray(d.labelColumn) ? d.labelColumn : [d.labelColumn]).map(col);
  const sectionCol = d.sections ? col(d.sections.column) : null;
  const sectionLabels = d.sections?.labels?.map(normalizeLabel);
  const textFields = new Set(d.textFields ?? []);
  const header = d.months ? readMonthsHeader(ctx, d.months) : null;
  const groupEmptyCol = d.groups ? col(d.groups.emptyColumn) : null;
  const groupCodeCol = d.groups?.codeColumn ? col(d.groups.codeColumn) : null;
  const topLevel = new Set((d.groups?.topLevelCodes ?? []).map(normalizeLabel));
  const headerInLabelColumn = !!d.start.column && labelCols.includes(col(d.start.column));
  let section: string | null = null;
  let group: string | null = null;
  let stack: { depth: number; name: string }[] = [];
  const out: TableRow[] = [];
  let order = 0;
  for (let r = start.r; r <= endRow; r++) {
    let openedSection = false;
    if (sectionCol != null) {
      const s = ctx.sheet.text(r, sectionCol);
      if (s && (!sectionLabels || sectionLabels.includes(normalizeLabel(s)))) { section = s; openedSection = true; group = null; stack = []; }
    }
    if (r === start.r && headerInLabelColumn) continue; // linha de cabeçalho da tabela
    let name = '';
    let nameCol = 0;
    for (const c of labelCols) { const t = ctx.sheet.text(r, c); if (t) { name = t; nameCol = c; break; } }
    if (!name) continue;
    const values: Record<string, ExtractedValue> = {};
    const source: Record<string, string> = { name: ctx.ref(r, nameCol) };
    const errors: Record<string, string> = {};
    let hasValue = false;
    for (const [field, letter] of Object.entries(d.columns)) {
      const isText = textFields.has(field);
      const x = ctx.read(r, col(letter), isText ? 'text' : 'number');
      if (x.empty) continue;
      values[field] = x.value; source[field] = x.source;
      if (x.error) errors[field] = x.error;
      if (!isText && (typeof x.value === 'number' || x.error)) hasValue = true;
    }
    let months: MonthlyValue[] | undefined;
    let monthsSource: string | undefined;
    if (header) {
      const m = readMonths(ctx, r, header);
      months = m.months; monthsSource = m.source;
      if (m.months.some((x) => x.value != null || x.error)) hasValue = true;
    }
    const isSection = openedSection && nameCol === sectionCol;
    // Grupo: a coluna indicada (unidade) está vazia. O código diz o nível.
    const isGroup = groupEmptyCol != null && !isSection && ctx.sheet.cell(r, groupEmptyCol) == null;
    const code = groupCodeCol != null ? String(ctx.sheet.value(r, groupCodeCol) ?? '').trim() : '';
    let path: string | null = stack.length ? stack.map((p) => p.name).join(' / ') : null;
    if (groupEmptyCol != null && !isSection) {
      if (isGroup && (topLevel.has(normalizeLabel(code)) || !code)) { group = name; stack = []; path = null; }
      else {
        const depth = codeDepth(code);
        stack = stack.filter((p) => p.depth < depth);
        path = stack.length ? stack.map((p) => p.name).join(' / ') : null;
        if (isGroup) stack.push({ depth, name });
      }
    }
    if (!hasValue) continue; // sem valores: só abre seção ou grupo
    let kind: TableRow['kind'] = 'item';
    if (startsWithAny(name, d.totals)) kind = 'total';
    else if (startsWithAny(name, d.subtotals)) kind = 'subtotal';
    else if (isSection) kind = 'section';
    else if (isGroup) kind = 'group';
    out.push({
      category: ctx.category, sheet: ctx.official, line: ctx.line, table: d.key, order: order++, section, kind, name,
      group: kind === 'group' && group === name ? null : group, subgroup: path,
      values, source, ...(Object.keys(errors).length ? { errors } : {}), ...(months ? { months, monthsSource } : {}),
    });
  }
  return out;
}

/* ---------- tabela por linha (uma linha por LT) ---------- */

export interface LineTableRow {
  number: number; r: number; values: Record<string, ExtractedValue>; source: Record<string, string>; errors: Record<string, string>; units: Record<string, string>;
}

/** Linhas consecutivas numeradas a partir de 1 logo abaixo do cabeçalho; para no primeiro número fora da sequência. */
export function readLineTable(ctx: ExtractionContext, d: LineTableDefinition, validLines?: Set<number>): LineTableRow[] {
  const header = ctx.locate(d.header, { context: d.key });
  if (!header) return [];
  const lineCol = col(d.lineColumn);
  const textFields = new Set(d.textFields ?? []);
  // Nomes das colunas nomeadas.
  const named: { c: number; key: string; unit?: string }[] = [];
  for (const n of d.namedColumns ?? []) {
    let currentGroup = '';
    for (let c = col(n.from); c <= col(n.to); c++) {
      if (n.groupRow != null) { const g = ctx.sheet.text(header.r + n.groupRow, c); if (g) currentGroup = g; }
      const name = ctx.sheet.text(header.r + n.nameRow, c);
      if (!name) continue;
      named.push({ c, key: [n.prefix, currentGroup, name].filter(Boolean).join('|'), unit: n.unit });
    }
  }
  const out: LineTableRow[] = [];
  let expected = 1;
  for (let r = header.r + 1; r <= header.r + 20 && expected <= 99; r++) {
    const v = ctx.sheet.value(r, lineCol);
    if (!isInteger(v)) { if (out.length || expected > 1) break; continue; }
    if (v !== expected) break;
    expected++;
    if (validLines && !validLines.has(v)) continue;
    const row: LineTableRow = { number: v, r, values: {}, source: {}, errors: {}, units: {} };
    for (const [field, letter] of Object.entries(d.columns ?? {})) {
      const x = ctx.read(r, col(letter), textFields.has(field) ? 'text' : 'number');
      if (x.empty) continue;
      row.values[field] = x.value; row.source[field] = x.source;
      if (x.error) row.errors[field] = x.error;
    }
    for (const n of named) {
      const x = ctx.read(r, n.c);
      if (x.empty) continue;
      row.values[n.key] = x.value; row.source[n.key] = x.source;
      if (x.error) row.errors[n.key] = x.error;
      if (n.unit) row.units[n.key] = n.unit;
    }
    out.push(row);
  }
  return out;
}

/* ---------- matriz (colunas por LT ou por item) ---------- */

export interface MatrixCell { line: number | null; column: string | null; key: string; value: ExtractedValue; source: string; error?: string }

export function readMatrix(ctx: ExtractionContext, d: MatrixDefinition, validLines?: Set<number>): MatrixCell[] {
  const header = ctx.locate(d.header, { context: d.key });
  if (!header) return [];
  const c0 = d.fromColumn ? col(d.fromColumn) : header.c + 1;
  const columns: { c: number; line: number | null; name: string | null }[] = [];
  for (const x of ctx.sheet.row(header.r)) {
    if (x.c < c0 || x.error) continue;
    if (d.summaryColumn && x.c === col(d.summaryColumn)) continue;
    if (d.columns === 'lineNumber') {
      if (isInteger(x.v, 1, 10) && (!validLines || validLines.has(x.v))) columns.push({ c: x.c, line: x.v, name: null });
    } else if (typeof x.v === 'string' && x.v.trim()) columns.push({ c: x.c, line: null, name: x.v.replace(/\s+/g, ' ').trim() });
  }
  if (d.summaryColumn) columns.push({ c: col(d.summaryColumn), line: null, name: null });
  const subs = Object.entries(d.subColumns ?? { value: 0 });
  const rows: { r: number; key: string }[] = [];
  if (d.rows) {
    const lc = d.labelColumn ? col(d.labelColumn) : undefined;
    for (const row of d.rows) {
      const p = ctx.locate({ ...row, column: row.column ?? (lc ? d.labelColumn : undefined) }, { context: `${d.key}.${row.key}` });
      if (p) rows.push({ r: p.r, key: row.key });
    }
  }
  for (const f of d.fixedRows ?? []) rows.push({ r: header.r + f.offset, key: f.key });
  if (d.list) {
    const ci = col(d.list.indexColumn);
    const cl = d.list.labelColumn ? col(d.list.labelColumn) : null;
    for (let r = header.r + d.list.offset; r <= ctx.sheet.maxRow; r++) {
      const idx = ctx.sheet.number(r, ci);
      if (idx == null) break;
      rows.push({ r, key: cl ? ctx.sheet.text(r, cl) || String(idx) : String(idx) });
    }
  }
  const out: MatrixCell[] = [];
  for (const row of rows) {
    for (const k of columns) {
      for (const [sub, shift] of subs) {
        const x = ctx.read(row.r, k.c + shift, d.type ?? (sub === 'type' ? 'text' : 'number'));
        if (x.empty) continue;
        const key = [row.key, k.name, subs.length > 1 || sub !== 'value' ? sub : null].filter(Boolean).join('|');
        out.push({ line: k.line, column: k.name, key, value: x.value, source: x.source, ...(x.error ? { error: x.error } : {}) });
      }
    }
  }
  return out;
}

/* ---------- séries mensais (histograma) ---------- */

export function readMonthlySeries(ctx: ExtractionContext, d: MonthlySeriesDefinition): HistogramSeries[] {
  const header = readMonthsHeader(ctx, d.months);
  if (!header) return [];
  const ct = col(d.titleColumn);
  const titles: { r: number; key: string; title: string }[] = [];
  for (const b of d.blocks) {
    const p = ctx.locate({ label: b.title, column: d.titleColumn }, { context: `bloco ${b.key}` });
    if (p) titles.push({ r: p.r, key: b.key, title: b.title });
  }
  titles.sort((a, b) => a.r - b.r);
  // Fim de cada bloco: o título seguinte (de qualquer bloco "HISTOGRAMA…" da coluna de título).
  const allTitles = ctx.sheet.rows().filter((r) => normalizeLabel(ctx.sheet.text(r, ct)).startsWith('HISTOGRAMA'));
  const cl = col(d.labelColumn);
  const cc = d.codeColumn ? col(d.codeColumn) : null;
  const out: HistogramSeries[] = [];
  const spans = new Map<string, { from: number; to: number }>();
  for (const t of titles) {
    const end = allTitles.find((r) => r > t.r) ?? ctx.sheet.maxRow + 1;
    let order = 0;
    let from = 0, to = 0;
    for (let r = t.r + 1; r < end; r++) {
      const name = ctx.sheet.text(r, cl);
      if (!name) continue;
      const m = readMonths(ctx, r, header);
      if (!m.months.some((x) => (x.value != null && x.value !== 0) || x.error)) continue; // função ou equipamento sem uso
      const code = cc != null ? ctx.sheet.value(r, cc) : null;
      from ||= r; to = r;
      out.push({
        sheet: ctx.official, line: ctx.line, block: t.key, order: order++, code: code == null ? null : String(code), name, unit: d.unit,
        months: m.months, source: m.source, nameSource: ctx.ref(r, cl),
      });
    }
    if (order) spans.set(t.key, { from, to });
    else if (d.warnEmptyBlocks) {
      ctx.addFinding({ kind: 'warning', cell: cellAddress(t.r, ct), detail: `Bloco "${t.title}" sem quantidades em nenhum mês` });
    }
  }
  if (d.total) {
    const used = d.total.blocks.some((b) => spans.has(b)) ? d.total.blocks : (d.total.fallback ?? []).filter((b) => spans.has(b));
    const series = out.filter((s) => used.includes(s.block));
    if (series.length) {
      const months: MonthlyValue[] = header.columns.map((_, i) => {
        const base = { number: header.numbers[i], date: header.dates[i] };
        const error = series.find((s) => s.months[i].error)?.months[i].error;
        return error ? { ...base, value: null, error } : { ...base, value: Math.round(series.reduce((t, s) => t + (s.months[i].value ?? 0), 0) * 1000) / 1000 };
      });
      const ranges = used.map((b) => spans.get(b)).filter((x): x is { from: number; to: number } => !!x);
      const c0 = header.columns[0], c1 = header.columns[header.columns.length - 1];
      out.push({
        sheet: ctx.official, line: ctx.line, block: d.total.key, order: 0, code: null, name: d.total.name, unit: d.unit, months,
        source: ranges.map((f) => ctx.range(f.from, c0, f.to, c1)).join(' + '), nameSource: `soma de ${used.join(' e ')}`,
      });
    }
  }
  return out;
}
