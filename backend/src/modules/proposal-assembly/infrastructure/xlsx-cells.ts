// Modelo do cliente em .xlsx/.xlsm: leitura das linhas (textos, fórmulas e células vazias) e gravação de valores
// célula a célula numa cópia, editando só o XML das abas atingidas; o resto do pacote (estilos, macros, fórmulas,
// mesclagens) fica como está. O Excel recalcula ao abrir.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { ModelRow } from '../domain/client-model.js';

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&');
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const colNumber = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const colLetters = (n: number) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const parseRef = (ref: string) => { const m = /^([A-Z]+)(\d+)$/.exec(ref)!; return { col: colNumber(m[1]), row: Number(m[2]) }; };

/** Abas do pacote: nome → caminho do XML. */
function sheetPaths(files: Record<string, Uint8Array>): { name: string; path: string; hidden: boolean }[] {
  const wb = strFromU8(files['xl/workbook.xml'] ?? new Uint8Array());
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels'] ?? new Uint8Array());
  const target: Record<string, string> = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1])?.[1], tg = /\bTarget="([^"]+)"/.exec(m[1])?.[1];
    if (id && tg) target[id] = tg;
  }
  const out: { name: string; path: string; hidden: boolean }[] = [];
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = decode(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '');
    const rid = /\br:id="([^"]*)"/.exec(m[1])?.[1];
    if (rid && target[rid]) out.push({ name, path: 'xl/' + target[rid].replace(/^\/?xl\//, '').replace(/^\//, ''), hidden: /\bstate="(hidden|veryHidden)"/.test(m[1]) });
  }
  return out;
}

function sharedStrings(files: Record<string, Uint8Array>): string[] {
  const xml = files['xl/sharedStrings.xml'] ? strFromU8(files['xl/sharedStrings.xml']) : '';
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => decode(t[1])).join(''));
}

interface ParsedCell { ref: string; col: number; text: string | null; number: number | null; formula: boolean }

function parseRows(xml: string, ss: string[]): Map<number, ParsedCell[]> {
  const rows = new Map<number, ParsedCell[]>();
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = /\br="([A-Z]+\d+)"/.exec(m[1])?.[1];
    if (!ref) continue;
    const t = /\bt="([^"]+)"/.exec(m[1])?.[1];
    const body = m[2] ?? '';
    const formula = /<f\b/.test(body);
    const v = /<v>([^<]*)<\/v>/.exec(body)?.[1];
    const inline = /<is>([\s\S]*?)<\/is>/.exec(body)?.[1];
    let text: string | null = null, number: number | null = null;
    if (t === 's' && v !== undefined) text = ss[Number(v)] ?? null;
    else if (t === 'inlineStr' && inline) text = [...inline.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((x) => decode(x[1])).join('');
    else if (t === 'str' && v !== undefined) text = decode(v);
    else if (v !== undefined && !t) number = Number(v);
    const { col, row } = parseRef(ref);
    const list = rows.get(row) ?? [];
    list.push({ ref, col, text: text?.replace(/\s+/g, ' ').trim() || null, number, formula });
    rows.set(row, list);
  }
  return rows;
}

export interface ReadLimits { maxSheets: number; maxRows: number; maxCols: number }

/**
 * Linhas do modelo com texto: os textos (cabeçalhos e descrições) e as células vazias à direita do primeiro texto,
 * até a última coluna usada da aba. Células com fórmula ou valor não entram como vazias. Abas ocultas ficam de fora.
 */
export function readModelRows(bytes: Uint8Array, limits: ReadLimits): { rows: ModelRow[]; truncated: string | null } {
  const files = unzipSync(bytes);
  if (!files['xl/workbook.xml']) throw new Error('O arquivo não é uma planilha Excel (.xlsx/.xlsm) válida');
  const ss = sharedStrings(files);
  const sheets = sheetPaths(files).filter((s) => !s.hidden && files[s.path]);
  const notes: string[] = [];
  if (sheets.length > limits.maxSheets) notes.push(`só as ${limits.maxSheets} primeiras de ${sheets.length} abas`);
  const out: ModelRow[] = [];
  for (const s of sheets.slice(0, limits.maxSheets)) {
    const rows = parseRows(strFromU8(files[s.path]), ss);
    const lastCol = Math.min(limits.maxCols, Math.max(0, ...[...rows.values()].flat().filter((c) => c.text || c.formula || c.number !== null).map((c) => c.col)));
    let count = 0;
    for (const r of [...rows.keys()].sort((a, b) => a - b)) {
      const cells = rows.get(r)!;
      const texts = cells.filter((c) => c.text).sort((a, b) => a.col - b.col);
      if (!texts.length) continue;
      if (++count > limits.maxRows) { notes.push(`aba ${s.name}: só as ${limits.maxRows} primeiras linhas com texto`); break; }
      const busy = new Set(cells.filter((c) => c.text || c.formula || c.number !== null).map((c) => c.col));
      const empty: string[] = [];
      for (let c = texts[0].col + 1; c <= lastCol; c++) if (!busy.has(c)) empty.push(`${colLetters(c)}${r}`);
      out.push({ sheet: s.name, row: r, texts: texts.map((c) => ({ cell: c.ref, text: c.text!.slice(0, 120) })), emptyCells: empty });
    }
  }
  return { rows: out, truncated: notes.length ? notes.join('; ') : null };
}

/** Grava números nas células indicadas de uma cópia; recusa célula que tenha fórmula. */
export function writeCells(bytes: Uint8Array, cells: { sheet: string; cell: string; value: number }[]): Uint8Array {
  const files = unzipSync(bytes);
  const sheets = sheetPaths(files);
  const bySheet = new Map<string, { cell: string; value: number }[]>();
  for (const c of cells) bySheet.set(c.sheet, [...(bySheet.get(c.sheet) ?? []), c]);
  for (const [name, list] of bySheet) {
    const s = sheets.find((x) => x.name === name);
    if (!s || !files[s.path]) throw new Error(`Aba ${name} não existe no modelo`);
    let xml = strFromU8(files[s.path]);
    for (const c of list) xml = setNumber(xml, c.cell, c.value);
    files[s.path] = strToU8(xml);
  }
  // O Excel recalcula as fórmulas do modelo (totais) ao abrir a cópia.
  const wbXml = strFromU8(files['xl/workbook.xml']);
  files['xl/workbook.xml'] = strToU8(/<calcPr\b/.test(wbXml)
    ? wbXml.replace(/<calcPr\b([^>]*?)(\/?)>/, (_, a: string, close: string) => `<calcPr${a.replace(/\s*fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"${close}>`)
    : wbXml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>'));
  const z: Zippable = {};
  for (const [n, b] of Object.entries(files)) z[n] = [b, { level: /\.(png|jpe?g|gif|emf|wmf|bin)$/i.test(n) ? 0 : 6 }];
  return zipSync(z);
}

/** Valor numérico numa célula: mantém o estilo da célula existente; cria a célula (e a linha) na ordem certa. */
export function setNumber(xml: string, ref: string, value: number): string {
  const { col, row } = parseRef(ref);
  const cellXml = (attrs: string) => `<c r="${ref}"${attrs}><v>${value}</v></c>`;
  const existing = new RegExp(`<c\\b([^>]*?)\\br="${escapeRe(ref)}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`).exec(xml);
  if (existing) {
    if (/<f\b/.test(existing[3] ?? '')) throw new Error(`A célula ${ref} tem fórmula: não é gravada`);
    const attrs = `${existing[1]}${existing[2]}`.replace(/\s*\bt="[^"]*"/, '').replace(/\s+$/, '');
    return xml.slice(0, existing.index) + cellXml(attrs ? ` ${attrs.trim()}` : '') + xml.slice(existing.index + existing[0].length);
  }
  const rowRe = new RegExp(`<row\\b([^>]*?)\\br="${row}"([^>]*?)(/>|>([\\s\\S]*?)</row>)`);
  const r = rowRe.exec(xml);
  if (r) {
    const open = `<row${r[1]}r="${row}"${r[2]}>`;
    const body = r[4] ?? '';
    // Insere antes da primeira célula de coluna maior.
    let at = body.length;
    for (const m of body.matchAll(/<c\b[^>]*\br="([A-Z]+)\d+"/g)) if (colNumber(m[1]) > col) { at = m.index!; break; }
    const newBody = body.slice(0, at) + cellXml('') + body.slice(at);
    // Atualiza o intervalo "spans" da linha quando a nova coluna fica fora dele.
    const fixedOpen = open.replace(/\bspans="(\d+):(\d+)"/, (_, a: string, b: string) => `spans="${Math.min(Number(a), col)}:${Math.max(Number(b), col)}"`);
    return xml.slice(0, r.index) + `${fixedOpen}${newBody}</row>` + xml.slice(r.index + r[0].length);
  }
  // Linha nova, antes da primeira linha de número maior.
  const newRow = `<row r="${row}">${cellXml('')}</row>`;
  for (const m of xml.matchAll(/<row\b[^>]*\br="(\d+)"/g)) if (Number(m[1]) > row) return xml.slice(0, m.index) + newRow + xml.slice(m.index);
  if (/<sheetData\s*\/>/.test(xml)) return xml.replace(/<sheetData\s*\/>/, `<sheetData>${newRow}</sheetData>`);
  return xml.replace('</sheetData>', `${newRow}</sheetData>`);
}
