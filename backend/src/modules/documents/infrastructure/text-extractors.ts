// Extração de texto por formato. Tudo em memória, a partir do conteúdo já lido (o original não é tocado).
import { Injectable } from '@nestjs/common';
import mammoth from 'mammoth';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { openWorkbookReader } from '@rag-ofertas/spreadsheets';
import { unzipSync, strFromU8 } from 'fflate';
import { sheetUnits, type TextUnit } from '../domain/chunking.js';
import { DEFAULT_LIMITS } from '../domain/analysis-scope.js';
import { parseKml, routeText } from '../domain/route.js';
import type { ExtractedContent, TextExtractor } from '../application/ports.js';
import { TesseractOcr } from './ocr.js';

const MIN_PAGE_CHARS = 25;

const decodeEntities = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const stripTags = (html: string) => decodeEntities(html.replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|li|tr|h\d)>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<[^>]+>/g, ''));

const HEADING_MARK = '\u0001';
const CLAUSE_WORD = /^cl[aá]usula\s+(\d+(?:\.\d+)*|[ivxlc]+)\b/i;
const CLAUSE_NUMBER = /^(\d{1,2}(?:\.\d{1,3}){1,5})\.?\s*[-–—)]?\s+\S/;
const CLAUSE_TITLE = /^(\d{1,2})\s*[.)\-–—]\s+[A-ZÀ-Ú]{3,}/;
/** Linha do sumário: rótulo da cláusula com o número da página no fim. */
const TOC_LINE = /\s\.*\s*\d{1,3}$/;

/** Número da cláusula no início da linha ("CLÁUSULA 3 – PRAZO", "15.1.4.1. A compensação…", "5. PRAZO"); null fora de cláusula. */
export function clauseAt(line: string): string | null {
  const m = CLAUSE_WORD.exec(line) ?? CLAUSE_NUMBER.exec(line) ?? CLAUSE_TITLE.exec(line);
  return m ? m[1] : null;
}

/**
 * Seções de um DOCX: cada título (estilo de título do Word) ou cada cláusula numerada abre uma seção, para a
 * fonte apontar a cláusula. Linhas do sumário não abrem seção. O texto antes da primeira seção é o início do documento.
 */
export function docxUnits(html: string): TextUnit[] {
  const marked = html.replace(/<h[1-6][^>]*>/g, `$&${HEADING_MARK}`);
  const lines = stripTags(marked).split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim());
  const units: TextUnit[] = [];
  let cur: { section: string | null; locator: string; lines: string[] } = { section: null, locator: 'início do documento', lines: [] };
  const flush = () => {
    const text = cur.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (text) units.push({ text, section: cur.section, locator: cur.locator });
  };
  for (const raw of lines) {
    const heading = raw.startsWith(HEADING_MARK);
    const line = raw.replace(HEADING_MARK, '').trim();
    if (!line) { cur.lines.push(''); continue; }
    // Seção nova até o segundo nível ("15.1"); subcláusulas mais fundas (15.1.4.1) ficam dentro dela.
    const found = heading ? null : clauseAt(line);
    const clause = found && found.split('.').length <= 2 ? found : null;
    if (heading) {
      flush();
      cur = { section: line, locator: `seção "${line.slice(0, 120)}"`, lines: [line] };
    } else if (clause && !TOC_LINE.test(line)) {
      flush();
      const label = /^cl[aá]usula/i.test(line) ? line.slice(0, 120) : `cláusula ${clause}`;
      cur = { section: line.slice(0, 120), locator: label, lines: [line] };
    } else {
      cur.lines.push(line);
    }
  }
  flush();
  return units;
}

export interface ExtractorLimits { ocrMaxPages: number; ocrBudgetMs: number; sheetMaxRows: number }

@Injectable()
export class DefaultTextExtractor implements TextExtractor {
  private readonly ocr = new TesseractOcr();

  constructor(private readonly limits: ExtractorLimits = { ocrMaxPages: DEFAULT_LIMITS.ocrMaxPages, ocrBudgetMs: DEFAULT_LIMITS.ocrBudgetMs, sheetMaxRows: DEFAULT_LIMITS.sheetMaxRows }) {}

  ocrAvailable() { return this.ocr.isAvailable(); }

  async extract(kind: 'pdf' | 'docx' | 'spreadsheet' | 'route' | 'text', bytes: Uint8Array, name: string): Promise<ExtractedContent> {
    switch (kind) {
      case 'pdf': return this.pdf(bytes);
      case 'docx': return this.docx(bytes);
      case 'spreadsheet': return this.spreadsheet(bytes);
      case 'route': return this.route(bytes, name);
      case 'text': return this.text(bytes);
    }
  }

  private async pdf(bytes: Uint8Array): Promise<ExtractedContent> {
    // O pdfjs pode transferir o buffer recebido: trabalha numa cópia para manter os bytes para o OCR.
    const task = getDocument({ data: bytes.slice(), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    const doc = await task.promise;
    const units: TextUnit[] = [];
    const empty: number[] = [];
    try {
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const text = content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('').trim();
        if (text.replace(/\s/g, '').length >= MIN_PAGE_CHARS) units.push({ text, page: p, locator: `página ${p}` });
        else empty.push(p);
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
    const pages = doc.numPages;
    let detail: string | null = null;
    let ocrPages = 0;
    if (empty.length) {
      if (await this.ocr.isAvailable()) {
        const target = empty.slice(0, this.limits.ocrMaxPages);
        const ocr = await this.ocr.pages(bytes, target, this.limits.ocrBudgetMs);
        for (const p of target) {
          const t = (ocr.texts.get(p) ?? '').trim();
          if (t.replace(/\s/g, '').length >= MIN_PAGE_CHARS) { units.push({ text: t, page: p, locator: `página ${p} (OCR)`, ocr: true }); ocrPages++; }
        }
        units.sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
        const notes: string[] = [];
        if (empty.length > target.length) notes.push(`OCR limitado às primeiras ${target.length} de ${empty.length} páginas sem texto`);
        if (ocr.skippedByBudget.length) notes.push(`OCR interrompido pelo limite de ${Math.round(this.limits.ocrBudgetMs / 1000)} s: ${ocr.skippedByBudget.length} página(s) sem leitura`);
        if (ocr.failed.length) notes.push(`OCR falhou na(s) página(s) ${ocr.failed.join(', ')}`);
        detail = notes.join('; ') || null;
      } else {
        detail = `${empty.length} de ${pages} páginas sem texto; reconhecimento de texto indisponível (pdftoppm e tesseract ausentes)`;
      }
    }
    const textStatus = !units.length ? 'no_text' : ocrPages > 0 && ocrPages === units.length ? 'ocr' : 'text';
    if (!units.length && !detail) detail = 'PDF sem texto extraível';
    return { units, pages, textStatus, detail, title: units[0]?.text.slice(0, 400) ?? '', route: null };
  }

  private async docx(bytes: Uint8Array): Promise<ExtractedContent> {
    const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
    const units = docxUnits(html);
    return { units, pages: null, textStatus: units.length ? 'text' : 'no_text', detail: units.length ? null : 'documento sem texto', title: units[0]?.text.slice(0, 400) ?? '', route: null };
  }

  private spreadsheet(bytes: Uint8Array): ExtractedContent {
    const wb = openWorkbookReader(bytes);
    const units: TextUnit[] = [];
    const limited: string[] = [];
    for (const name of wb.sheetNames) {
      const sheet = wb.read({ [name]: { rows: this.limits.sheetMaxRows, cols: 80 } })[name];
      if (!sheet) continue;
      const rows: { row: number; text: string }[] = [];
      for (const r of sheet.rows()) {
        const cells = sheet.row(r).filter((c) => !c.error && c.v !== '' && c.v !== null && c.v !== undefined).map((c) => String(c.v).replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (cells.length) rows.push({ row: r, text: cells.join(' | ') });
      }
      if (sheet.maxRow >= this.limits.sheetMaxRows) limited.push(name);
      units.push(...sheetUnits(name, rows));
    }
    const detail = limited.length ? `lidas só as primeiras ${this.limits.sheetMaxRows} linhas das abas ${limited.join(', ')}` : null;
    return { units, pages: null, textStatus: units.length ? 'text' : 'no_text', detail: detail ?? (units.length ? null : 'planilha sem texto'), title: wb.sheetNames.join(', '), route: null };
  }

  private route(bytes: Uint8Array, name: string): ExtractedContent {
    let xml: string;
    if (/\.kml$/i.test(name)) xml = strFromU8(bytes);
    else {
      const files = unzipSync(bytes, { filter: (f) => /\.kml$/i.test(f.name) });
      const main = files['doc.kml'] ? 'doc.kml' : Object.keys(files)[0];
      if (!main) return { units: [], pages: null, textStatus: 'no_text', detail: 'KMZ sem arquivo KML', title: '', route: null };
      xml = strFromU8(files[main]);
    }
    const route = parseKml(xml);
    const text = routeText(route, name);
    return { units: [{ text, section: 'traçado', locator: 'traçado' }], pages: null, textStatus: 'text', detail: route.municipalities.length ? null : 'o arquivo não informa municípios', title: route.name ?? name, route };
  }

  private text(bytes: Uint8Array): ExtractedContent {
    const text = new TextDecoder('utf-8').decode(bytes);
    const lines = text.split(/\r?\n/);
    const units: TextUnit[] = [];
    for (let i = 0; i < lines.length; i += 40) {
      const block = lines.slice(i, i + 40).join('\n').trim();
      if (block) units.push({ text: block, locator: `linhas ${i + 1} a ${Math.min(i + 40, lines.length)}` });
    }
    return { units, pages: null, textStatus: units.length ? 'text' : 'no_text', detail: null, title: text.slice(0, 400), route: null };
  }
}
