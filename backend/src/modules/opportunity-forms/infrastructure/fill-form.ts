// Preenchimento de uma ficha FI.ELN.GEN-06.06 em branco: localiza cada campo pelo rótulo da célula, troca o texto da
// célula de valor (mantendo a formatação do primeiro trecho) e escreve os riscos propostos na coluna "Aspecto valorado".
// Campos manuais e campos sem valor ficam com o texto-guia do formulário.
import { DocxPackage } from '../../../shared/infrastructure/docx/docx-package.js';
import { elements, mapParagraphs, paragraphText } from '../../../shared/infrastructure/docx/ooxml.js';
import { FORM_FIELDS, RISK_TABLE_MARKER, RISK_TOPICS, normalizeLabel, type FormField, type FormId, type FormValue } from '../domain/form-map.js';
import { riskCellText } from '../domain/form-risks.js';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface FormRiskText { topic: string; summary: string; refs: string[] }

export interface FillFormResult {
  bytes: Uint8Array;
  /** Campos com dado: preenchidos (com a fonte) ou pendentes (com o motivo). */
  fields: (FormValue & { status: 'filled' | 'pending' })[];
  /** Campos de julgamento, deixados com o texto-guia. */
  manual: string[];
  /** Rótulos do mapa que não estão na ficha (revisão diferente do formulário). */
  unmatched: string[];
  risks: number;
}

const paragraphs = (xml: string) => [...xml.matchAll(/<w:p\b(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g)].map((m) => m[0]);
const cellText = (xml: string) => paragraphs(xml).map((p) => paragraphText(p)).join(' ');

/** Propriedades do parágrafo e do primeiro trecho, para o texto novo herdar a formatação. */
function props(p: string): { pPr: string; rPr: string } {
  const pPr = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p)?.[0] ?? '';
  const run = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/.exec(p)?.[0] ?? '';
  const rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(run)?.[0] ?? /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(pPr)?.[0] ?? '';
  return { pPr, rPr };
}

const runOf = (rPr: string, text: string) => `<w:r>${rPr}<w:t xml:space="preserve">${escape(text)}</w:t></w:r>`;

/** Troca todo o texto da célula: um parágrafo por linha do valor, com a formatação do primeiro parágrafo. */
export function setCellText(cell: string, text: string): string {
  const ps = paragraphs(cell);
  if (!ps.length) return cell;
  const { pPr, rPr } = props(ps[0]);
  const body = text.split('\n').map((line) => `<w:p>${pPr}${line ? runOf(rPr, line) : ''}</w:p>`).join('');
  const first = cell.indexOf(ps[0]);
  const last = cell.lastIndexOf(ps[ps.length - 1]) + ps[ps.length - 1].length;
  return cell.slice(0, first) + body + cell.slice(last);
}

/** Acrescenta o valor ao parágrafo do rótulo ("Código:" → "Código: 2026-050"), sem negrito. */
function appendInline(cell: string, label: string, value: string): string {
  const target = paragraphs(cell).find((p) => normalizeLabel(paragraphText(p)).startsWith(normalizeLabel(label)));
  if (!target) return cell;
  const runs = [...target.matchAll(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g)];
  const rPr = (/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(runs[runs.length - 1]?.[0] ?? '')?.[0] ?? '').replace(/<w:bCs?\/>|<w:bCs? w:val="[^"]*"\/>/g, '');
  const next = target.replace(/<\/w:p>$/, `${runOf(rPr, ` ${value}`)}</w:p>`);
  return cell.replace(target, next);
}

interface Hit { table: number; row: number; cell: number }

/** Preenche a ficha com os valores e os riscos; devolve o arquivo e o registro de cada campo. */
export function fillForm(bytes: Uint8Array, form: FormId, values: Map<string, FormValue>, risks: FormRiskText[]): FillFormResult {
  const pkg = DocxPackage.open(bytes);
  const xml = pkg.read('word/document.xml');
  const tables = elements(xml, 'w:tbl').map((t) => ({ ...t, rows: elements(t.xml, 'w:tr').map((r) => ({ ...r, cells: elements(r.xml, 'w:tc') })) }));
  const riskTable = tables.findIndex((t) => normalizeLabel(cellText(t.xml)).includes(normalizeLabel(RISK_TABLE_MARKER)));

  // Localização de cada campo: a primeira célula (fora da tabela de riscos) cujo texto começa pelo rótulo.
  const find = (f: FormField): Hit | null => {
    const label = normalizeLabel(f.label);
    for (const [ti, t] of tables.entries()) {
      if (ti === riskTable) continue;
      for (const [ri, r] of t.rows.entries()) for (const [ci, c] of r.cells.entries()) {
        const ok = f.inline
          ? paragraphs(c.xml).some((p) => normalizeLabel(paragraphText(p)).startsWith(label))
          : normalizeLabel(cellText(c.xml)).startsWith(label);
        if (ok) return { table: ti, row: ri + (f.rowOffset ?? 0), cell: ci + (f.offset ?? 1) };
      }
    }
    return null;
  };

  // Novas células por posição.
  const edits = new Map<string, string>();
  const key = (h: Hit) => `${h.table}|${h.row}|${h.cell}`;
  const cellAt = (h: Hit) => tables[h.table]?.rows[h.row]?.cells[h.cell]?.xml ?? null;
  const fields: FillFormResult['fields'] = [];
  const manual: string[] = [];
  const unmatched: string[] = [];
  for (const f of FORM_FIELDS[form]) {
    if (f.kind === 'manual') { manual.push(f.title); if (!find(f)) unmatched.push(f.label); continue; }
    const v = values.get(f.key) ?? { key: f.key, title: f.title, value: null, reason: 'sem fonte na base', source: null };
    const hit = find(f);
    const current = hit ? edits.get(key(hit)) ?? cellAt(hit) : null;
    if (!hit || current === null) { unmatched.push(f.label); fields.push({ ...v, title: f.title, value: null, status: 'pending', reason: 'rótulo não encontrado na ficha', source: null }); continue; }
    if (!v.value) { fields.push({ ...v, title: f.title, status: 'pending' }); continue; }
    edits.set(key(hit), f.inline ? appendInline(current, f.label, v.value) : setCellText(current, v.value));
    fields.push({ ...v, title: f.title, status: 'filled' });
  }

  // Riscos: coluna "Aspecto valorado" (terceira) da linha do tema; o nível fica em branco.
  let written = 0;
  if (riskTable >= 0) {
    for (const [ri, r] of tables[riskTable].rows.entries()) {
      const label = normalizeLabel(cellText(r.cells[0]?.xml ?? ''));
      const topic = RISK_TOPICS.find((t) => label.startsWith(normalizeLabel(t.label)));
      const risk = topic && risks.find((x) => x.topic === topic.label);
      if (!risk || !r.cells[2]) continue;
      edits.set(`${riskTable}|${ri}|2`, setCellText(r.cells[2].xml, riskCellText(risk.summary, risk.refs)));
      written++;
    }
  }

  // Reconstrói linhas, tabelas e o documento, de trás para a frente.
  let doc = xml;
  for (let ti = tables.length - 1; ti >= 0; ti--) {
    const t = tables[ti];
    let tbl = t.xml;
    for (let ri = t.rows.length - 1; ri >= 0; ri--) {
      const r = t.rows[ri];
      let row = r.xml;
      for (let ci = r.cells.length - 1; ci >= 0; ci--) {
        const e = edits.get(`${ti}|${ri}|${ci}`);
        if (e !== undefined) row = row.slice(0, r.cells[ci].start) + e + row.slice(r.cells[ci].end);
      }
      if (row !== r.xml) tbl = tbl.slice(0, r.start) + row + tbl.slice(r.end);
    }
    if (tbl !== t.xml) doc = doc.slice(0, t.start) + tbl + doc.slice(t.end);
  }
  pkg.write('word/document.xml', doc);
  return { bytes: pkg.toBytes(), fields, manual, unmatched, risks: written };
}

/** Textos da ficha (para conferência e testes). */
export function formTexts(bytes: Uint8Array): string[] {
  const out: string[] = [];
  mapParagraphs(DocxPackage.open(bytes).read('word/document.xml'), (p, t) => { if (t.trim()) out.push(t.trim()); return p; });
  return out;
}
