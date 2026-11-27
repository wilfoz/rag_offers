// Leitor mínimo de XLSX/XLSM: descompacta só as abas pedidas e lê os valores em cache das células.
// As planilhas de cálculo têm 30–47 MB e ~140 abas; ler só 5 abas leva ~30 ms.
import { unzipSync, strFromU8 } from 'fflate';

export type CellValue = string | number | boolean;
export type SheetMap = Map<string, CellValue>; // chave "linha,coluna" (1-based)
export interface SheetSpec { maxRow: number; maxCol: number; optional?: boolean }

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string): string =>
  s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
  });
export const colNum = (L: string): number => { let n = 0; for (let i = 0; i < L.length; i++) n = n * 26 + (L.charCodeAt(i) - 64); return n; };

function parseShared(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    let s = '';
    for (const t of m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) s += t[1];
    out.push(decode(s));
  }
  return out;
}

function parseSheet(xml: string, shared: string[], { maxRow, maxCol }: SheetSpec): SheetMap {
  const g: SheetMap = new Map();
  const reRow = /<row\b[^>]*\br="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
  let r: RegExpExecArray | null;
  while ((r = reRow.exec(xml))) {
    const rn = +r[1];
    if (rn > maxRow) break;
    if (!r[2]) continue;
    for (const c of r[2].matchAll(/<c\b r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const cn = colNum(c[1]);
      if (cn > maxCol || !c[4]) continue;
      const t = /\bt="(\w+)"/.exec(c[3])?.[1] ?? 'n';
      let v: CellValue;
      if (t === 'inlineStr') { v = decode(/<t[^>]*>([\s\S]*?)<\/t>/.exec(c[4])?.[1] ?? ''); }
      else {
        const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(c[4]); if (!vm) continue;
        const raw = vm[1];
        if (t === 's') v = shared[+raw];
        else if (t === 'str' || t === 'e') v = decode(raw);
        else if (t === 'b') v = raw === '1';
        else v = +raw;
      }
      if (v === '' || v == null) continue;
      g.set(`${rn},${cn}`, v);
    }
  }
  return g;
}

/** Lê apenas as abas pedidas. */
export function readSheets(buf: ArrayBuffer | Uint8Array, spec: Record<string, SheetSpec>): { sheetNames: string[]; sheets: Record<string, SheetMap> } {
  const wb = openWorkbook(buf);
  return { sheetNames: wb.sheetNames, sheets: wb.read(spec) };
}

/** Abre o arquivo uma vez (índice de abas e textos compartilhados) para ler abas em mais de uma etapa */
export function openWorkbook(buf: ArrayBuffer | Uint8Array): { sheetNames: string[]; read: (spec: Record<string, SheetSpec>) => Record<string, SheetMap> } {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const meta = unzipSync(u8, { filter: (f) => ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].includes(f.name) });
  if (!meta['xl/workbook.xml']) throw new Error('Arquivo não é uma planilha Excel (.xlsx/.xlsm) válida');
  const wb = strFromU8(meta['xl/workbook.xml']);
  const rels = strFromU8(meta['xl/_rels/workbook.xml.rels'] ?? new Uint8Array());
  const relMap: Record<string, string> = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1])?.[1]; const tg = /\bTarget="([^"]+)"/.exec(m[1])?.[1];
    if (id && tg) relMap[id] = tg;
  }
  const sheetNames: string[] = []; const caminho: Record<string, string> = {};
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = decode(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '');
    const rid = /\br:id="([^"]*)"/.exec(m[1])?.[1];
    sheetNames.push(name);
    if (rid && relMap[rid]) caminho[name] = 'xl/' + relMap[rid].replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  let shared: string[] | null = null;
  const read = (spec: Record<string, SheetSpec>): Record<string, SheetMap> => {
    const target = Object.fromEntries(Object.keys(spec).filter((n) => caminho[n]).map((n) => [n, caminho[n]]));
    const wanted = new Set(Object.values(target));
    const files = wanted.size ? unzipSync(u8, { filter: (f) => wanted.has(f.name) }) : {};
    shared ??= meta['xl/sharedStrings.xml'] ? parseShared(strFromU8(meta['xl/sharedStrings.xml'])) : [];
    const sheets: Record<string, SheetMap> = {};
    for (const [name, p] of Object.entries(target)) if (files[p]) sheets[name] = parseSheet(strFromU8(files[p]), shared, spec[name]);
    return sheets;
  };
  return { sheetNames, read };
}
