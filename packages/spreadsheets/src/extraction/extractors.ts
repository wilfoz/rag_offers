// Extratores das abas que não cabem nas primitivas do mapa: cronograma (CR{n}), composição das equipes
// (DesEquipos, lida por fluxo), solos (Suelos) e cadeias (Cadenas). As colunas vêm dos parâmetros do mapa.
import { cellAddress, columnNumber, isFormulaErrorText, normalizeLabel, type Cell } from './reader';
import type { CellRead, ExtractionContext } from './engine';
import type { Crew, CrewItem, ExtractedValue, Finding, ScheduleActivity, TechnicalDatum } from './model';

const col = columnNumber;
const hasLetter = /\p{L}/u;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/* ---------- CR{n}: cronograma de serviços ---------- */

export interface ScheduleParams {
  firstRow: number;
  columns: Record<'crew' | 'section' | 'name' | 'start' | 'end' | 'unit' | 'quantity' | 'duration' | 'unitCost', string>;
  unitCostPrefix: string;
  ignoredSections?: string[];
}

/**
 * Atividades: linha com nome (C), unidade (G), quantidade (J) e custo unitário "BRL/…" (N). Cada linha de equipe
 * (A = número do equipamento) traz na linha seguinte o início (F), o fim (G) e a duração (L); sem duração, a equipe
 * não está alocada. Atividade sem equipe alocada fica sem meses de início e de fim.
 */
export function extractSchedule(ctx: ExtractionContext, p: ScheduleParams): ScheduleActivity[] {
  const k = Object.fromEntries(Object.entries(p.columns).map(([n, l]) => [n, col(l)])) as Record<keyof ScheduleParams['columns'], number>;
  const ignored = (p.ignoredSections ?? []).map(normalizeLabel);
  const out: ScheduleActivity[] = [];
  let section = '', group = '', subgroup = '';
  let current: (ScheduleActivity & { crewsFrom?: number; crewsTo?: number }) | null = null;
  const close = () => {
    if (current?.crewsFrom != null) current.source.crews = ctx.range(current.crewsFrom, k.crew, current.crewsTo!, k.crew);
    if (current) { delete current.crewsFrom; delete current.crewsTo; }
  };
  const s = ctx.sheet;
  for (let r = p.firstRow; r <= s.maxRow; r++) {
    const A = s.value(r, k.crew), B = s.value(r, k.section), C = s.value(r, k.name);
    const G = s.value(r, k.unit), J = s.value(r, k.quantity), N = s.value(r, k.unitCost), F = s.value(r, k.start);
    if (typeof B === 'string' && hasLetter.test(B) && !isFormulaErrorText(B) && !ignored.some((x) => normalizeLabel(B).startsWith(x))) {
      close(); section = B.replace(/\s+/g, ' ').trim().toUpperCase(); group = ''; subgroup = ''; current = null;
      continue;
    }
    if (typeof C !== 'string' || !hasLetter.test(C) || isFormulaErrorText(C)) continue;
    const c = C.replace(/\s+/g, ' ').trim();
    const blank = A == null && G == null && J == null && F == null && N == null;
    if (blank && /^\p{L}/u.test(c)) {
      close();
      if (c === c.toUpperCase()) { group = c; subgroup = ''; } else subgroup = c;
      current = null;
      continue;
    }
    if (isNumber(A)) {
      if (!current) continue;
      const start = s.number(r + 1, k.start), end = s.number(r + 1, k.end), duration = s.number(r + 1, k.duration);
      if (start == null || end == null || !duration || duration <= 0 || end < start) continue;
      current.crews++;
      current.crewsFrom ??= r; current.crewsTo = r;
      if (current.startMonth == null || start < current.startMonth) { current.startMonth = start; current.source.startMonth = ctx.ref(r + 1, k.start); }
      if (current.endMonth == null || end > current.endMonth) { current.endMonth = end; current.source.endMonth = ctx.ref(r + 1, k.end); }
      continue;
    }
    if (A == null && /^\p{L}/u.test(c) && typeof N === 'string' && N.trim().toUpperCase().startsWith(p.unitCostPrefix.toUpperCase())
      && isNumber(J) && J > 0 && typeof G === 'string') {
      close();
      current = {
        sheet: ctx.official, line: ctx.line!, order: out.length, section, group, subgroup, name: c, unit: G.trim(),
        quantity: round(J), crews: 0, startMonth: null, endMonth: null,
        source: { name: ctx.ref(r, k.name), unit: ctx.ref(r, k.unit), quantity: ctx.ref(r, k.quantity) },
      };
      out.push(current);
    }
  }
  close();
  return out;
}

/* ---------- DesEquipos: composição das equipes, por fluxo ---------- */

export interface CrewsParams {
  markerColumn: string;
  markerValueColumn: string;
  descriptionColumn: string;
  crewMarker: string;
  descriptionMarker: string;
  sections: Record<string, CrewItem['kind']>;
  columns: Record<CrewItem['kind'], Record<string, string>>;
  textFields?: string[];
}

/** Consome as linhas da aba uma a uma (leitura por fluxo) e monta as equipes. */
export function crewsStreamReader(sheetName: string, p: CrewsParams, findings: Finding[]) {
  const cm = col(p.markerColumn), cv = col(p.markerValueColumn), cd = col(p.descriptionColumn);
  const sections = Object.entries(p.sections).map(([label, kind]) => [normalizeLabel(label), kind] as const);
  const columns = Object.fromEntries(Object.entries(p.columns).map(([t, cs]) => [t, Object.entries(cs).map(([n, l]) => [n, col(l)] as const)])) as Record<CrewItem['kind'], (readonly [string, number])[]>;
  const textFields = new Set(p.textFields ?? []);
  const crewMarker = normalizeLabel(p.crewMarker), descriptionMarker = normalizeLabel(p.descriptionMarker);
  const crews: Crew[] = [];
  let current: Crew | null = null;
  let section: CrewItem['kind'] | null = null;
  const ref = (r: number, c: number) => `${sheetName}!${cellAddress(r, c)}`;
  const text = (x: Cell | undefined) => (x && typeof x.v === 'string' && !x.error ? x.v.replace(/\s+/g, ' ').trim() : '');

  return {
    row(r: number, cells: Cell[]): void {
      const m = new Map(cells.map((x) => [x.c, x]));
      const marker = normalizeLabel(text(m.get(cm)));
      if (marker === crewMarker && isNumber(m.get(cv)?.v)) {
        current = { number: m.get(cv)!.v as number, description: '', people: 0, roles: 0, source: { number: ref(r, cv) }, items: [] };
        crews.push(current); section = null;
        return;
      }
      if (!current) return;
      if (marker.startsWith(descriptionMarker)) { current.description = text(m.get(cd)); current.source.description = ref(r, cd); return; }
      const s = sections.find(([label]) => marker === label);
      if (s) { section = s[1]; return; }
      if (!section) return;
      const code = m.get(col(p.columns[section].code ?? p.markerValueColumn));
      const name = text(m.get(col(p.columns[section].name ?? p.descriptionColumn)));
      if (!code || !isNumber(code.v) || !name) return;
      const item: CrewItem = { kind: section, order: current.items.length, code: code.v, name, quantity: null, values: {}, source: {} };
      const errors: Record<string, string> = {};
      for (const [field, c] of columns[section]) {
        if (field === 'code' || field === 'name') { item.source[field] = ref(r, c); continue; }
        const x = m.get(c);
        if (!x) continue;
        let v: ExtractedValue;
        if (x.error) {
          v = null; errors[field] = x.error;
          findings.push({ kind: 'formula_error', sheet: sheetName, cell: cellAddress(r, c), detail: `${x.error} gravado como indisponível`, found: x.error });
        } else if (textFields.has(field)) v = typeof x.v === 'string' ? x.v.trim() : String(x.v);
        else v = isNumber(x.v) ? x.v : null;
        if (field === 'quantity') item.quantity = typeof v === 'number' ? v : null;
        item.values[field] = v; item.source[field] = ref(r, c);
      }
      if (Object.keys(errors).length) item.errors = errors;
      current.items.push(item);
      if (section === 'labor') { current.roles++; current.people += item.quantity ?? 0; }
    },
    result(): Crew[] { return crews; },
  };
}

/* ---------- Suelos: torres por solo, fundação e estrutura ---------- */

export interface SoilsParams {
  anchorLabel: string; anchorColumn: string; totalColumn: string; lineColumn: string; headerLabel: string;
  columns: Record<'soil' | 'foundation' | 'structure' | 'share' | 'towers', string>;
}

/** Blocos ancorados em "Numero total de torres"; o número da linha está na coluna C logo acima. */
export function extractSoils(ctx: ExtractionContext, p: SoilsParams, validLines: Set<number>): TechnicalDatum[] {
  const s = ctx.sheet;
  const ca = col(p.anchorColumn), cl = col(p.lineColumn), ct = col(p.totalColumn);
  const k = Object.fromEntries(Object.entries(p.columns).map(([n, l]) => [n, col(l)])) as Record<keyof SoilsParams['columns'], number>;
  const target = normalizeLabel(p.anchorLabel);
  const anchors = s.rows().filter((r) => normalizeLabel(s.text(r, ca)).startsWith(target));
  const out: TechnicalDatum[] = [];
  const datum = (line: number, key: string, read: CellRead): TechnicalDatum =>
    ({ sheet: ctx.official, line, group: 'soils', key, value: read.value, source: read.source, ...(read.error ? { error: read.error } : {}) });
  anchors.forEach((r0, i) => {
    const end = anchors[i + 1] ?? r0 + 400;
    let line = i + 1;
    for (let r = r0 - 1; r >= r0 - 4; r--) { const v = s.number(r, cl); if (v != null && Number.isInteger(v)) { line = v; break; } }
    if (!validLines.has(line)) return;
    out.push(datum(line, 'total_towers', ctx.read(r0, ct)));
    let header = -1;
    for (let r = r0; r < Math.min(end, r0 + 10); r++) if (normalizeLabel(s.text(r, k.soil)) === normalizeLabel(p.headerLabel)) { header = r; break; }
    if (header < 0) { ctx.addFinding({ kind: 'missing_label', detail: `Cabeçalho "${p.headerLabel}" do bloco da linha ${line} não encontrado` }); return; }
    let n = 0;
    for (let r = header + 1; r < end; r++) {
      const soil = s.text(r, k.soil);
      if (!soil) { if (s.value(r, k.share) === 1) break; continue; }
      const towers = ctx.read(r, k.towers);
      if (typeof towers.value !== 'number' || towers.value <= 0) { if (towers.error) out.push(datum(line, `${n}|towers`, towers)); continue; }
      const prefix = `item ${++n}`;
      out.push(datum(line, `${prefix}|soil`, ctx.read(r, k.soil, 'text')));
      out.push(datum(line, `${prefix}|foundation`, ctx.read(r, k.foundation, 'text')));
      out.push(datum(line, `${prefix}|structure`, ctx.read(r, k.structure, 'text')));
      out.push(datum(line, `${prefix}|share`, ctx.read(r, k.share)));
      out.push(datum(line, `${prefix}|towers`, towers));
    }
  });
  return out;
}

/* ---------- Cadenas: cadeias e isoladores ---------- */

export interface InsulatorStringsParams {
  lineColumn: string; nameColumn: string; headerLabel: string; headerColumn: string;
  conductorColumns: { from: string; to: string };
  /** Chave → rótulo do descritor; as chaves terminadas em `_count` são números, as demais, texto. */
  descriptors: Record<string, string>;
  towerColumn: string; towerTypeColumn: string; towerCountColumn: string;
}

/**
 * Bloco por linha (número na coluna B e nome na C). No cabeçalho "Cadena", os tipos de cadeia do condutor;
 * abaixo, os descritores (condutor, número e tipo de isolador) e, por tipo de torre, a quantidade de torres e
 * de cadeias por torre. A quantidade total de cada cadeia é a soma de torres × cadeias por torre.
 */
export function extractInsulatorStrings(ctx: ExtractionContext, p: InsulatorStringsParams, validLines: Set<number>): TechnicalDatum[] {
  const s = ctx.sheet;
  const cl = col(p.lineColumn), cn = col(p.nameColumn), ch = col(p.headerColumn);
  const c0 = col(p.conductorColumns.from), c1 = col(p.conductorColumns.to);
  const ct = col(p.towerColumn), ctt = col(p.towerTypeColumn), cq = col(p.towerCountColumn);
  const blocks = s.rows().filter((r) => { const v = s.number(r, cl); return v != null && Number.isInteger(v) && v >= 1 && v <= 10 && !!s.text(r, cn); });
  const out: TechnicalDatum[] = [];
  const datum = (line: number, key: string, value: ExtractedValue, source: string, error?: string, unit?: string): TechnicalDatum =>
    ({ sheet: ctx.official, line, group: 'insulator_strings', key, value, source, ...(error ? { error } : {}), ...(unit ? { unit } : {}) });
  blocks.forEach((r0, i) => {
    const line = s.number(r0, cl)!;
    if (!validLines.has(line)) return;
    const end = blocks[i + 1] ?? s.maxRow + 1;
    let header = -1;
    for (let r = r0; r < Math.min(end, r0 + 15); r++) if (normalizeLabel(s.text(r, ch)) === normalizeLabel(p.headerLabel)) { header = r; break; }
    if (header < 0) return;
    const types: { c: number; name: string }[] = [];
    for (let c = c0; c <= c1; c++) { const t = s.text(header, c); if (t) types.push({ c, name: t }); }
    let lastDescriptor = header;
    for (const [key, label] of Object.entries(p.descriptors)) {
      let rr = -1;
      for (let r = header; r < Math.min(end, header + 10); r++) if (normalizeLabel(s.text(r, ch)) === normalizeLabel(label)) { rr = r; break; }
      if (rr < 0) continue;
      lastDescriptor = Math.max(lastDescriptor, rr);
      for (const t of types) {
        const x = ctx.read(rr, t.c, key.endsWith('_count') ? 'number' : 'text');
        if (!x.empty) out.push(datum(line, `string|${t.name}|${key}`, x.value, x.source, x.error));
      }
    }
    const totals = new Map<string, { sum: number; from: number; to: number; c: number }>();
    for (let r = lastDescriptor + 1; r < end; r++) {
      const tower = s.text(r, ct);
      const count = ctx.read(r, cq);
      if (!tower || typeof count.value !== 'number') continue;
      out.push(datum(line, `tower|${tower}|quantity`, count.value, count.source));
      const towerType = ctx.read(r, ctt, 'text');
      if (!towerType.empty) out.push(datum(line, `tower|${tower}|type`, towerType.value, towerType.source));
      for (const t of types) {
        const x = ctx.read(r, t.c);
        if (x.empty) continue;
        out.push(datum(line, `tower|${tower}|${t.name}`, x.value, x.source, x.error, 'cadeias por torre'));
        if (typeof x.value === 'number') {
          const total = totals.get(t.name) ?? { sum: 0, from: r, to: r, c: t.c };
          total.sum += x.value * count.value; total.to = r;
          totals.set(t.name, total);
        }
      }
    }
    for (const [name, total] of totals) {
      out.push(datum(line, `string|${name}|total_quantity`, round(total.sum), `${ctx.range(total.from, cq, total.to, cq)} × ${ctx.range(total.from, total.c, total.to, total.c).split('!')[1]}`, undefined, 'cadeias'));
    }
  });
  return out;
}

/* ---------- Info&Cond: matriz de condições da oferta ---------- */

export interface ConditionsParams {
  /** Chave → rótulo do cabeçalho; o primeiro localiza a linha do cabeçalho, os demais são procurados nela. */
  headers: Record<string, string>;
  groupColumn: string;
  itemColumn: string;
  /** Rótulo do grupo (coluna de grupos) → chave do grupo. */
  groups: Record<string, string>;
  /** Grupos de perguntas (IMPUESTOS): a primeira célula preenchida à direita do item é a resposta (`answer`). */
  answerGroups?: string[];
  /** Linhas lidas abaixo do cabeçalho. */
  maxRows: number;
}

/**
 * Matriz "CONDICIONES": cada item (coluna de itens) dentro de um grupo (coluna de grupos), com o valor de cada
 * cabeçalho. O valor de um cabeçalho é a primeira célula preenchida entre a coluna do rótulo e a coluna antes do
 * cabeçalho seguinte (os rótulos ocupam células mescladas). Sem o cabeçalho, registra a ausência da matriz.
 */
export function extractConditions(ctx: ExtractionContext, p: ConditionsParams): TechnicalDatum[] {
  const s = ctx.sheet;
  const [firstKey, firstLabel] = Object.entries(p.headers)[0];
  const anchor = s.find(firstLabel, { exact: true });
  if (!anchor) {
    ctx.addFinding({ kind: 'missing_label', detail: `Matriz de condições sem o cabeçalho "${firstLabel}": responsáveis por item não extraídos` });
    return [];
  }
  const headers = [{ key: firstKey, c: anchor.c }];
  for (const [key, label] of Object.entries(p.headers).slice(1)) {
    const x = s.find(label, { fromRow: anchor.r, toRow: anchor.r });
    if (x) headers.push({ key, c: x.c });
    else ctx.addFinding({ kind: 'missing_label', detail: `Matriz de condições sem o cabeçalho "${label}"` });
  }
  headers.sort((a, b) => a.c - b.c);
  const spans = headers.map((h, i) => ({ key: h.key, from: h.c, to: (headers[i + 1]?.c ?? h.c + 6) - 1 }));
  const cg = col(p.groupColumn), ci = col(p.itemColumn);
  const groups = Object.entries(p.groups).map(([label, key]) => ({ label: normalizeLabel(label), key }));
  const out: TechnicalDatum[] = [];
  const datum = (key: string, read: CellRead): TechnicalDatum =>
    ({ sheet: ctx.official, line: null, group: 'conditions', key, value: read.value, source: read.source, ...(read.error ? { error: read.error } : {}) });
  let group: { key: string; r: number } | null = null;
  let n = 0;
  for (const r of s.rows()) {
    if (r <= anchor.r || r > anchor.r + p.maxRows) continue;
    const g = normalizeLabel(s.text(r, cg));
    const found = g ? groups.find((x) => g.startsWith(x.label)) : undefined;
    if (found) { group = { key: found.key, r }; continue; }
    const item = s.text(r, ci);
    if (!item || !group) continue;
    const prefix = `item ${++n}`;
    out.push({ sheet: ctx.official, line: null, group: 'conditions', key: `${prefix}|group`, value: group.key, source: ctx.ref(group.r, cg) });
    out.push(datum(`${prefix}|name`, ctx.read(r, ci, 'text')));
    if (p.answerGroups?.includes(group.key)) {
      for (let c = spans[0].from; c <= spans[spans.length - 1].to; c++) {
        const x = ctx.read(r, c, 'text');
        if (!x.empty) { out.push(datum(`${prefix}|answer`, x)); break; }
      }
      continue;
    }
    for (const span of spans) {
      for (let c = span.from; c <= span.to; c++) {
        const x = ctx.read(r, c, 'text');
        if (!x.empty) { out.push(datum(`${prefix}|${span.key}`, x)); break; }
      }
    }
  }
  if (!n) ctx.addFinding({ kind: 'warning', detail: 'Matriz de condições sem itens abaixo do cabeçalho' });
  return out;
}
