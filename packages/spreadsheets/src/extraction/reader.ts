// Leitor de planilhas para a extração (add-cost-workbook-extraction, tarefas 2.1, 2.2 e 2.4).
// Parte do leitor `xlsxlite` copiado do painel atual (src/lib/xlsxlite.ts, sem alteração) e acrescenta:
// - leitura a partir do caminho, só com abertura para leitura (o arquivo nunca é gravado);
// - o tipo de cada célula, para distinguir erro de fórmula (#REF!, #N/A…) de texto e nunca tratá-lo como zero;
// - leitura por fluxo de uma aba, linha a linha, sem montar o XML inteiro em memória (aba DesEquipos);
// - o modo de cálculo gravado no arquivo, para avisar quando os valores podem estar defasados.
import fs from 'node:fs';
import { Unzip, UnzipInflate, strFromU8, unzipSync } from 'fflate';

export type CellContent = string | number | boolean;

export interface Cell {
  r: number;
  c: number;
  /** Valor gravado (o último calculado pelo Excel). Em célula com erro, o texto do erro. */
  v: CellContent;
  /** Tipo do erro de fórmula gravado (#REF!, #N/A, #DIV/0!…), quando a célula tem erro. */
  error?: string;
}

/** Limites da leitura de uma aba em memória. */
export interface ReadLimits { rows: number; cols: number }

export const columnLetter = (n: number): string => {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
};
export const columnNumber = (letters: string): number => {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
};
/** Endereço no formato do Excel: (42, 4) → "D42". */
export const cellAddress = (r: number, c: number): string => `${columnLetter(c)}${r}`;
export const parseCellAddress = (address: string): { r: number; c: number } => {
  const m = /^([A-Z]+)(\d+)$/i.exec(address.trim());
  if (!m) throw new Error(`Endereço de célula inválido: ${address}`);
  return { r: Number(m[2]), c: columnNumber(m[1]) };
};

/** Erros de fórmula que o Excel grava como valor (tipo "e"). */
const FORMULA_ERROR_RE = /^#(REF!|N\/A|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|SPILL!|CALC!|GETTING_DATA|FIELD!|BLOCKED!|CONNECT!|BUSY!|UNKNOWN!)$/;
export const isFormulaErrorText = (v: unknown): boolean => typeof v === 'string' && FORMULA_ERROR_RE.test(v.trim());

/** Data do Excel (número de série) em ISO; null fora da faixa de datas plausíveis. */
export const serialToIsoDate = (v: unknown): string | null => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 20000 || v > 80000) return null;
  return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
};

/** Rótulo normalizado para comparação: sem acentos, maiúsculo, espaços simples. */
export const normalizeLabel = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeEntities = (s: string): string =>
  s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });

function readSharedStrings(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    let s = '';
    for (const t of m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) s += t[1];
    out.push(decodeEntities(s));
  }
  return out;
}

const CELL_RE = /<c\b r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

/** Células de uma linha (o conteúdo entre <row> e </row>). */
function readRowCells(rn: number, content: string, shared: string[], maxCol: number, out: (c: Cell) => void): void {
  for (const m of content.matchAll(CELL_RE)) {
    const cn = columnNumber(m[1]);
    if (cn > maxCol || !m[4]) continue;
    const t = /\bt="(\w+)"/.exec(m[3])?.[1] ?? 'n';
    let v: CellContent;
    let error: string | undefined;
    if (t === 'inlineStr') v = decodeEntities(/<t[^>]*>([\s\S]*?)<\/t>/.exec(m[4])?.[1] ?? '');
    else {
      const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(m[4]);
      if (!vm) continue;
      const raw = vm[1];
      if (t === 's') v = shared[Number(raw)] ?? '';
      else if (t === 'e') { v = decodeEntities(raw); error = String(v); }
      else if (t === 'str') v = decodeEntities(raw);
      else if (t === 'b') v = raw === '1';
      else v = Number(raw);
    }
    if (v === '' || v == null) continue;
    out(error ? { r: rn, c: cn, v, error } : { r: rn, c: cn, v });
  }
}

const ROW_RE = /<row\b[^>]*\br="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;

/** Uma aba lida em memória, com acesso por posição e busca por rótulo. */
export class Sheet {
  private readonly byRow = new Map<number, Map<number, Cell>>();
  maxRow = 0;

  constructor(readonly name: string) {}

  add(c: Cell): void {
    let row = this.byRow.get(c.r);
    if (!row) { row = new Map(); this.byRow.set(c.r, row); }
    row.set(c.c, c);
    if (c.r > this.maxRow) this.maxRow = c.r;
  }

  cell(r: number, c: number): Cell | undefined { return this.byRow.get(r)?.get(c); }
  value(r: number, c: number): CellContent | undefined { return this.cell(r, c)?.v; }

  /** Texto da célula, sem espaços nas pontas; vazio quando não há texto. */
  text(r: number, c: number): string {
    const v = this.value(r, c);
    return typeof v === 'string' && !isFormulaErrorText(v) ? v.replace(/\s+/g, ' ').trim() : '';
  }

  /** Número da célula; null quando vazia, texto ou erro. */
  number(r: number, c: number): number | null {
    const x = this.cell(r, c);
    return x && !x.error && typeof x.v === 'number' && Number.isFinite(x.v) ? x.v : null;
  }

  /** Células de uma linha, em ordem de coluna. */
  row(r: number): Cell[] {
    return [...(this.byRow.get(r)?.values() ?? [])].sort((a, b) => a.c - b.c);
  }

  /** Números de linha com alguma célula, em ordem. */
  rows(): number[] { return [...this.byRow.keys()].sort((a, b) => a - b); }

  /**
   * Primeira célula de texto que começa pelo rótulo (ou é igual a ele, com `exact`), percorrendo as linhas
   * de cima para baixo. Comparação sem acentos, sem diferença de caixa e de espaços.
   */
  find(labels: string | string[], options: { column?: number; fromRow?: number; toRow?: number; exact?: boolean } = {}): Cell | null {
    const targets = (Array.isArray(labels) ? labels : [labels]).map(normalizeLabel);
    for (const r of this.rows()) {
      if (options.fromRow != null && r < options.fromRow) continue;
      if (options.toRow != null && r > options.toRow) break;
      for (const x of this.row(r)) {
        if (options.column != null && x.c !== options.column) continue;
        if (typeof x.v !== 'string' || x.error) continue;
        const t = normalizeLabel(x.v);
        if (targets.some((a) => (options.exact ? t === a : t.startsWith(a)))) return x;
      }
    }
    return null;
  }
}

export interface WorkbookReader {
  /** Nomes das abas, na ordem da planilha. */
  readonly sheetNames: string[];
  /** Modo de cálculo gravado (automatic, manual ou autoNoTable); null quando o arquivo não informa. */
  readonly calcMode: string | null;
  /** Lê as abas pedidas que existirem; as ausentes não aparecem no resultado. */
  read(request: Record<string, ReadLimits>): Record<string, Sheet>;
  /**
   * Lê uma aba por fluxo: entrega cada linha (com as células até `maxCol`) sem montar a aba inteira.
   * A função pode devolver `false` para parar a leitura. Devolve falso se a aba não existe.
   */
  readStream(name: string, maxCol: number, onRow: (r: number, cells: Cell[]) => boolean | void): boolean;
}

class StopReading extends Error {}

/** Abre a planilha só para leitura. Aceita o caminho do arquivo ou o conteúdo já lido. */
export function openWorkbookReader(source: string | Uint8Array): WorkbookReader {
  // readFileSync abre o arquivo com a flag "r": nenhuma gravação, nem de data de acesso pelo processo.
  const u8 = typeof source === 'string' ? new Uint8Array(fs.readFileSync(source, { flag: 'r' })) : source;
  let meta: Record<string, Uint8Array>;
  try {
    meta = unzipSync(u8, { filter: (f) => ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].includes(f.name) });
  } catch {
    throw new Error('O arquivo não é uma planilha Excel (.xlsx/.xlsm) válida');
  }
  if (!meta['xl/workbook.xml']) throw new Error('O arquivo não é uma planilha Excel (.xlsx/.xlsm) válida');
  const wb = strFromU8(meta['xl/workbook.xml']);
  const rels = strFromU8(meta['xl/_rels/workbook.xml.rels'] ?? new Uint8Array());
  const target: Record<string, string> = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1])?.[1];
    const tg = /\bTarget="([^"]+)"/.exec(m[1])?.[1];
    if (id && tg) target[id] = tg;
  }
  const sheetNames: string[] = [];
  const sheetPath: Record<string, string> = {};
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = decodeEntities(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '');
    const rid = /\br:id="([^"]*)"/.exec(m[1])?.[1];
    sheetNames.push(name);
    if (rid && target[rid]) sheetPath[name] = 'xl/' + target[rid].replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const calc = /<calcPr\b([^>]*)\/?>/.exec(wb)?.[1] ?? '';
  const calcMode = calc ? (/\bcalcMode="([^"]*)"/.exec(calc)?.[1] ?? 'auto') : null;
  const shared = meta['xl/sharedStrings.xml'] ? readSharedStrings(strFromU8(meta['xl/sharedStrings.xml'])) : [];

  const read = (request: Record<string, ReadLimits>): Record<string, Sheet> => {
    const names = Object.keys(request).filter((n) => sheetPath[n]);
    const files = new Set(names.map((n) => sheetPath[n]));
    const xmls = files.size ? unzipSync(u8, { filter: (f) => files.has(f.name) }) : {};
    const out: Record<string, Sheet> = {};
    for (const name of names) {
      const data = xmls[sheetPath[name]];
      if (!data) continue;
      const { rows, cols } = request[name];
      const sheet = new Sheet(name);
      const xml = strFromU8(data);
      ROW_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = ROW_RE.exec(xml))) {
        const rn = Number(m[1]);
        if (rn > rows) break;
        if (m[2]) readRowCells(rn, m[2], shared, cols, (c) => sheet.add(c));
      }
      out[name] = sheet;
    }
    return out;
  };

  const readStream = (name: string, maxCol: number, onRow: (r: number, cells: Cell[]) => boolean | void): boolean => {
    const file = sheetPath[name];
    if (!file) return false;
    let found = false;
    let rest = '';
    const decoder = new TextDecoder('utf-8');
    const consume = (text: string, final: boolean) => {
      rest += text;
      let last = 0;
      const re = /<row\b[^>]*\br="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(rest))) {
        const cells: Cell[] = [];
        if (m[2]) readRowCells(Number(m[1]), m[2], shared, maxCol, (c) => cells.push(c));
        last = re.lastIndex;
        if (onRow(Number(m[1]), cells) === false) throw new StopReading();
      }
      // Guarda só o trecho ainda incompleto (a partir da última linha fechada).
      rest = rest.slice(last);
      if (!final && rest.length > 1 << 20) {
        const i = rest.lastIndexOf('<row');
        if (i > 0) rest = rest.slice(i);
      }
    };
    const uz = new Unzip();
    uz.register(UnzipInflate);
    let failure: unknown = null;
    uz.onfile = (f) => {
      if (f.name !== file) return;
      found = true;
      f.ondata = (err, chunk, final) => {
        if (failure) return;
        if (err) { failure = err; return; }
        try { consume(decoder.decode(chunk, { stream: !final }), final); }
        catch (e) { failure = e; }
      };
      f.start();
    };
    // Entrega o arquivo em pedaços: cada pedaço comprimido vira um pedaço de XML de tamanho limitado.
    const STEP = 1 << 16;
    for (let i = 0; i < u8.length && !failure; i += STEP) uz.push(u8.subarray(i, Math.min(i + STEP, u8.length)), i + STEP >= u8.length);
    if (failure && !(failure instanceof StopReading)) throw failure;
    return found;
  };

  return { sheetNames, calcMode, read, readStream };
}
