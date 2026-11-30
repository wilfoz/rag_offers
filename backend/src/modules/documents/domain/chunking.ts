/** Divisão do texto em trechos, sem atravessar páginas ou seções, guardando a origem de cada um. */
import { detectLanguage, type Language } from './language.js';

/** Unidade de texto com origem própria: uma página, uma seção, um bloco de linhas de uma aba. */
export interface TextUnit { text: string; page?: number | null; section?: string | null; locator: string; ocr?: boolean }

export interface Chunk { position: number; page: number | null; section: string | null; locator: string; ocr: boolean; language: Language | null; content: string }

export interface ChunkOptions { size: number; overlap: number; minChars: number }
export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = { size: 1200, overlap: 150, minChars: 20 };

/** Ponto de corte perto do limite: fim de parágrafo, de frase ou de palavra, nessa ordem. */
function cutPoint(text: string, start: number, size: number): number {
  const end = Math.min(text.length, start + size);
  if (end === text.length) return end;
  const window = text.slice(start, end);
  const min = Math.floor(size * 0.5);
  for (const re of [/\n\s*\n/g, /[.;:!?]\s/g, /\n/g, /\s/g]) {
    let best = -1;
    for (const m of window.matchAll(re)) if (m.index! >= min) best = m.index! + m[0].length;
    if (best > 0) return start + best;
  }
  return end;
}

export function chunkUnits(units: TextUnit[], options: ChunkOptions = DEFAULT_CHUNK_OPTIONS): Chunk[] {
  const chunks: Chunk[] = [];
  for (const u of units) {
    // Caracteres de controle (o nulo, por exemplo) não são texto e o PostgreSQL recusa o nulo.
    const text = u.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (text.replace(/\s/g, '').length < options.minChars) continue;
    let start = 0;
    while (start < text.length) {
      const end = cutPoint(text, start, options.size);
      const content = text.slice(start, end).trim();
      if (content.replace(/\s/g, '').length >= options.minChars) {
        chunks.push({ position: chunks.length, page: u.page ?? null, section: u.section ?? null, locator: u.locator, ocr: !!u.ocr, language: detectLanguage(content), content });
      }
      if (end >= text.length) break;
      // Sobreposição: recomeça um pouco antes, no início de uma palavra.
      let next = Math.max(end - options.overlap, start + 1);
      const space = text.indexOf(' ', next);
      if (space > 0 && space < end) next = space + 1;
      start = next;
    }
  }
  return chunks;
}

/** Linhas de uma aba em blocos de até `size` caracteres, com o intervalo de linhas na origem. */
export function sheetUnits(sheet: string, rows: { row: number; text: string }[], size = DEFAULT_CHUNK_OPTIONS.size): TextUnit[] {
  const units: TextUnit[] = [];
  let buf: { row: number; text: string }[] = [];
  let len = 0;
  const flush = () => {
    if (!buf.length) return;
    const a = buf[0].row, b = buf[buf.length - 1].row;
    units.push({ text: buf.map((x) => x.text).join('\n'), section: sheet, locator: a === b ? `aba ${sheet}, linha ${a}` : `aba ${sheet}, linhas ${a} a ${b}` });
    buf = []; len = 0;
  };
  for (const r of rows) {
    if (len + r.text.length > size && buf.length) flush();
    buf.push(r); len += r.text.length + 1;
  }
  flush();
  return units;
}
