// Extração da planilha de custo "Calculo LT" pelo mapa declarativo (add-cost-workbook-extraction).
// Lê os valores gravados, em modo somente leitura, sem executar macros. As linhas vêm da aba Datos; as séries
// (CR{n}, S{n}, H{n}, Risk{n}, R{n}, D{n}) só são lidas para as linhas existentes. Aba ausente é registrada e a
// extração segue nas demais.
import { openWorkbookReader, normalizeLabel, columnNumber, type Sheet, type WorkbookReader } from './reader';
import { isSeriesSheet, loadExtractionMap, seriesSheetName, type ExtractionMap, type MonthlySeriesDefinition, type SheetDefinition } from './extraction-map';
import type { Finding, Indicator, TechnicalDatum, TransmissionLine, WorkbookExtraction } from './model';
import { ExtractionContext, readFields, readLineTable, readMatrix, readMonthlySeries, readTable } from './engine';
import { crewsStreamReader, extractConditions, extractInsulatorStrings, extractSchedule, extractSoils } from './extractors';

export interface FolderIdentity {
  /** Cliente identificado pelo nome da pasta (null quando a pasta não traz cliente). */
  client?: string | null;
  /** Código da oportunidade (por exemplo 2026-050 ou 004-2026). */
  code?: string | null;
  /** Categoria da oportunidade ('proposal', 'auction_study', 'non_standard'). */
  category?: string | null;
}

export interface ExtractionOptions {
  map?: ExtractionMap;
  /** Identidade da oportunidade pela pasta, para conferir a identificação gravada em Info&Cond. */
  folder?: FolderIdentity;
}

/** Aba real da planilha para um nome oficial: o próprio nome, um apelido ou a mesma grafia sem acento/caixa. */
function resolveSheet(wb: WorkbookReader, names: string[]): string | null {
  for (const n of names) if (wb.sheetNames.includes(n)) return n;
  const normalized = names.map(normalizeLabel);
  return wb.sheetNames.find((a) => normalized.includes(normalizeLabel(a))) ?? null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function extractCostWorkbook(source: string | Uint8Array, options: ExtractionOptions = {}): WorkbookExtraction {
  const startedAt = Date.now();
  const map = options.map ?? loadExtractionMap();
  const wb = openWorkbookReader(source);
  const findings: Finding[] = [];
  const out: WorkbookExtraction = {
    map: { model: map.model, version: map.version }, sheetCount: wb.sheetNames.length, calcMode: wb.calcMode,
    lines: [], fields: [], rows: [], schedule: [], histogram: [], crews: [], technicalData: [],
    sheets: { expected: [], read: [], missing: [], byAlias: [] }, findings, durationMs: 0,
  };

  const definition = (sheet: string) => map.sheets.find((s) => s.sheet === sheet);
  /** Resolve o nome real e registra prevista/lida/ausente/apelido. */
  const resolve = (d: SheetDefinition, n: number | null): string | null => {
    const official = n == null ? d.sheet : seriesSheetName(d.sheet, n);
    const candidates = [official, ...(d.aliases ?? []).map((x) => (n == null ? x : seriesSheetName(x, n)))];
    out.sheets.expected.push(official);
    const actual = resolveSheet(wb, candidates);
    if (!actual) {
      out.sheets.missing.push(official);
      findings.push({ kind: 'missing_sheet', sheet: official, detail: d.required ? `Aba obrigatória ${official} não encontrada` : `Aba ${official} não encontrada; as demais foram extraídas` });
      return null;
    }
    out.sheets.read.push(official);
    if (actual !== official) {
      out.sheets.byAlias.push({ official, actual });
      findings.push({ kind: 'sheet_by_alias', sheet: actual, detail: `Aba ${official} reconhecida pelo nome ${actual}` });
    }
    return actual;
  };

  // 1. Linhas (aba Datos).
  const datosDef = definition('Datos');
  if (!datosDef) throw new Error('O mapa não define a aba Datos');
  const datosSheet = resolve(datosDef, null);
  if (datosSheet) {
    const sheet = wb.read({ [datosSheet]: datosDef.limits })[datosSheet];
    const ctx = new ExtractionContext(sheet, datosDef.sheet, datosDef.category, null, findings);
    for (const t of datosDef.lineTables ?? []) {
      for (const l of readLineTable(ctx, t)) {
        const v = l.values;
        const name = typeof v.name === 'string' ? v.name : '';
        const kmField = ['chosen_length_km', 'report_length_km', 'refined_length_km'].find((k) => num(v[k]) != null && num(v[k])! > 0);
        if (l.number > map.maxLines || (!name && !kmField)) continue;
        const states: TransmissionLine['states'] = [];
        for (const [u, f] of [['state_1', 'state_1_share'], ['state_2', 'state_2_share']]) {
          const state = typeof v[u] === 'string' ? (v[u] as string).trim().toUpperCase() : '';
          if (/^[A-Z]{2}$/.test(state)) states.push({ state, share: num(v[f]) });
        }
        const lineSource: Record<string, string> = { number: ctx.ref(l.r, 2), ...l.source };
        if (kmField) lineSource.lengthKm = l.source[kmField];
        const datosKm = kmField ? num(v[kmField]) : null;
        out.lines.push({ number: l.number, voltageKv: num(v.voltage_kv), name, lengthKm: datosKm, datosLengthKm: datosKm, lengthSource: kmField ? 'Datos' : null, states, sheets: {}, source: lineSource });
        if (kmField) lineSource.datosLengthKm = l.source[kmField];
        for (const [k, x] of Object.entries(l.values)) out.fields.push({ category: 'lines', sheet: datosDef.sheet, line: l.number, group: t.key, key: k, value: x, source: l.source[k] ?? null, ...(l.errors[k] ? { error: l.errors[k] } : {}) });
      }
    }
  }
  const numbers = out.lines.map((l) => l.number);
  const validLines = new Set(numbers);

  // 2. Demais abas, uma definição por vez (as séries para cada linha existente).
  for (const d of map.sheets) {
    if (d === datosDef) continue;
    const targets: (number | null)[] = isSeriesSheet(d.sheet) ? numbers : [null];
    const actualNames = new Map<number | null, string>();
    for (const n of targets) { const r = resolve(d, n); if (r) actualNames.set(n, r); }
    if (isSeriesSheet(d.sheet)) {
      const series = d.sheet.replace('{n}', '');
      for (const l of out.lines) l.sheets[series] = actualNames.get(l.number) ?? null;
    }
    if (!actualNames.size) continue;
    if (d.read === 'stream') {
      for (const [n, actual] of actualNames) extractByStream(wb, d, actual, n);
      continue;
    }
    const loaded = wb.read(Object.fromEntries([...actualNames.values()].map((r) => [r, d.limits])));
    for (const [n, actual] of actualNames) {
      const sheet = loaded[actual];
      if (!sheet) continue;
      apply(d, sheet, n == null ? d.sheet : seriesSheetName(d.sheet, n), n);
    }
  }

  // 3. Extensão oficial: a de R{n} (decisão de 28/11/2026); Datos fica como conferência e alternativa.
  for (const l of out.lines) {
    const rSheet = `R${l.number}`;
    const r = out.fields.find((c) => c.sheet === rSheet && c.key === 'length_km');
    if (!r || typeof r.value !== 'number' || !(r.value > 0)) {
      if (l.lengthKm != null) findings.push({ kind: 'warning', sheet: rSheet, detail: `${rSheet} sem extensão · usada a de Datos` });
      continue;
    }
    const km = (x: number) => x.toFixed(1).replace('.', ',');
    if (l.datosLengthKm != null && Math.abs(r.value - l.datosLengthKm) > 0.01) {
      findings.push({
        kind: 'length_mismatch', sheet: rSheet, cell: r.source?.split('!')[1],
        detail: `${rSheet} traz ${km(r.value)} km e Datos ${km(l.datosLengthKm)} km · usada a de ${rSheet}`,
        expected: String(l.datosLengthKm), found: String(r.value),
      });
    }
    l.lengthKm = r.value;
    l.lengthSource = rSheet;
    if (r.source) l.source.lengthKm = r.source;
  }
  // Identificação de Info&Cond × pasta.
  checkIdentification(out.fields, options.folder, findings);
  out.durationMs = Date.now() - startedAt;
  return out;

  function apply(d: SheetDefinition, sheet: Sheet, official: string, n: number | null) {
    const ctx = new ExtractionContext(sheet, official, d.category, n, findings);
    const engineering = d.category === 'engineering';
    const target = (i: Indicator) => {
      if (engineering) out.technicalData.push({ sheet: i.sheet, line: i.line, group: i.group, key: i.key, value: i.value, source: i.source, ...(i.unit ? { unit: i.unit } : {}), ...(i.error ? { error: i.error } : {}) });
      else out.fields.push(i);
    };
    readFields(ctx, d.fields ?? []).forEach(target);
    for (const t of d.tables ?? []) out.rows.push(...readTable(ctx, t));
    for (const t of d.lineTables ?? []) {
      for (const l of readLineTable(ctx, t, validLines)) {
        for (const [k, v] of Object.entries(l.values)) {
          target({ category: d.category, sheet: official, line: l.number, group: t.key, key: k, value: v, source: l.source[k] ?? null, ...(l.units[k] ? { unit: l.units[k] } : {}), ...(l.errors[k] ? { error: l.errors[k] } : {}) });
        }
      }
    }
    for (const m of d.matrices ?? []) {
      for (const x of readMatrix(ctx, m, validLines)) {
        target({ category: d.category, sheet: official, line: x.line, group: m.key, key: x.key, value: x.value, source: x.source, ...(x.error ? { error: x.error } : {}) });
      }
    }
    for (const s of d.monthlySeries ?? []) {
      const series = readMonthlySeries(ctx, s);
      out.histogram.push(...series);
      if (s.checkIndirectStaff && !series.some((x) => x.block === s.checkIndirectStaff!.block)) checkIndirectStaff(official, s.checkIndirectStaff);
    }
    const p = d.params as never;
    if (d.extractor === 'schedule') out.schedule.push(...extractSchedule(ctx, p));
    else if (d.extractor === 'soils') out.technicalData.push(...extractSoils(ctx, p, validLines));
    else if (d.extractor === 'insulator_strings') out.technicalData.push(...extractInsulatorStrings(ctx, p, validLines));
    else if (d.extractor === 'conditions') out.technicalData.push(...extractConditions(ctx, p));
  }

  /** Bloco de pessoal indireto vazio no histograma: confere a quantidade de cargos da aba Indirectos. */
  function checkIndirectStaff(official: string, c: NonNullable<MonthlySeriesDefinition['checkIndirectStaff']>) {
    const actual = resolveSheet(wb, [c.sheet]);
    if (!actual) return;
    const sheet = wb.read({ [actual]: { rows: 400, cols: 20 } })[actual];
    const ctx = new ExtractionContext(sheet, c.sheet, 'histogram', null, []);
    const header = ctx.locate(c.header, { reportMissing: false });
    if (!header) return;
    const cq = columnNumber(c.quantityColumn);
    let sum = 0; let last = header.r;
    for (let r = header.r + 1; r <= sheet.maxRow; r++) { const q = sheet.number(r, cq); if (q != null && q > 0) { sum += q; last = r; } }
    if (sum > 0) {
      findings.push({
        kind: 'warning', sheet: official,
        detail: `Pessoal indireto sem quantidades em ${official}, mas a aba ${actual} tem cargos com quantidade `
          + `(soma de ${actual}!${c.quantityColumn}${header.r + 1}:${c.quantityColumn}${last}: ${sum}) · provável erro da planilha`,
      });
    }
  }

  function extractByStream(reader: WorkbookReader, d: SheetDefinition, actual: string, n: number | null) {
    if (d.extractor !== 'crews') throw new Error(`Leitura por fluxo sem extrator de fluxo: ${d.sheet}`);
    const crewsReader = crewsStreamReader(actual, d.params as never, findings);
    reader.readStream(actual, d.limits.cols, (r, cells) => { if (r > d.limits.rows) return false; crewsReader.row(r, cells); });
    void n;
    out.crews.push(...crewsReader.result());
  }
}

/** Compara o cliente (e, nos estudos de leilão, o leilão) de Info&Cond com a identidade da pasta. */
function checkIdentification(fields: Indicator[], folder: FolderIdentity | undefined, findings: Finding[]) {
  if (!folder) return;
  const info = (k: string) => fields.find((c) => c.sheet === 'Info&Cond' && c.key === k);
  const overlaps = (a: string, b: string) => { const x = normalizeLabel(a), y = normalizeLabel(b); return x.includes(y) || y.includes(x); };
  const client = info('client');
  if (folder.client && client && typeof client.value === 'string' && client.value.trim() && !overlaps(client.value, folder.client)) {
    findings.push({
      kind: 'identification_mismatch', sheet: 'Info&Cond', cell: client.source?.split('!')[1],
      detail: `Info&Cond traz o cliente "${client.value}" e a pasta "${folder.client}" · mantida a identificação da pasta`,
      expected: folder.client, found: client.value,
    });
  }
  const auction = info('auction');
  const m = folder.category === 'auction_study' && folder.code ? /^(\d{3})-(\d{4})$/.exec(folder.code) : null;
  if (m && auction && typeof auction.value === 'string' && auction.value.trim()) {
    const t = auction.value;
    if (!(t.includes(m[1]) && t.includes(m[2]))) {
      findings.push({
        kind: 'identification_mismatch', sheet: 'Info&Cond', cell: auction.source?.split('!')[1],
        detail: `Info&Cond traz o leilão "${t}" e a pasta ${folder.code} · mantida a identificação da pasta`,
        expected: folder.code ?? undefined, found: t,
      });
    }
  }
}

/** Dados técnicos de uma linha num mapa chave → valor (atalho para consultas e testes). */
export const lineTechnicalData = (x: WorkbookExtraction, sheet: string, line: number | null): Record<string, TechnicalDatum> =>
  Object.fromEntries(x.technicalData.filter((d) => d.sheet === sheet && d.line === line).map((d) => [`${d.group}.${d.key}`, d]));
