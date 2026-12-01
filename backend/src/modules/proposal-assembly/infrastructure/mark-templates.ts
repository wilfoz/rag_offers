// Cópia marcada de um template: aplica as regras de marcação (template-marks) ao original, sem alterá-lo.
import { CHARACTERISTICS_MARKER, MARK_RULES, PRICE_TABLE, type TemplateKind } from '../domain/template-marks.js';
import { DocxPackage } from '../../../shared/infrastructure/docx/docx-package.js';
import { elements, mapParagraphs, paragraphText, replaceAllInParagraph, setEmptyParagraphText } from '../../../shared/infrastructure/docx/ooxml.js';

export interface MarkReport { applied: { rule: string; count: number }[]; missing: string[] }

/** Marca o corpo do documento: parágrafos fora e dentro da tabela de características e a tabela de preços. */
export function markDocumentXml(xml: string, kind: TemplateKind): { xml: string; report: MarkReport } {
  const rules = MARK_RULES.filter((r) => r.docs.includes(kind));
  const counts = new Map<number, number>();
  const apply = (p: string, text: string, inChar: boolean) => {
    let out = p;
    rules.forEach((r, i) => {
      if (!!r.inCharacteristics !== inChar) return;
      if (!r.paragraph.test(text.trim())) return;
      const { xml: next, count } = replaceAllInParagraph(out, r.find, { value: r.value });
      if (count) { out = next; counts.set(i, (counts.get(i) ?? 0) + count); }
    });
    return out;
  };
  // Tabela de características: regras próprias só dentro dela.
  const tables = elements(xml, 'w:tbl');
  let result = '';
  let last = 0;
  for (const t of tables) {
    const isChar = t.xml.includes(CHARACTERISTICS_MARKER);
    const isPrice = kind === 'PC' && t.xml.includes(PRICE_TABLE.marker);
    result += mapParagraphs(xml.slice(last, t.start), (p, text) => apply(p, text, false));
    let tbl = mapParagraphs(t.xml, (p, text) => apply(p, text, isChar));
    if (isPrice) tbl = markPriceTable(tbl, counts);
    result += tbl;
    last = t.end;
  }
  result += mapParagraphs(xml.slice(last), (p, text) => apply(p, text, false));
  const applied = rules.map((r, i) => ({ rule: r.value, count: counts.get(i) ?? 0 }));
  const missing = applied.filter((a) => !a.count).map((a) => a.rule);
  if (kind === 'PC' && !counts.get(-1)) missing.push('tabela de preços');
  return { xml: result, report: { applied, missing } };
}

/** Linha "LT" e linha TOTAL da tabela de preços: marcadores nas células (vazias no original). */
function markPriceTable(tbl: string, counts: Map<number, number>): string {
  let out = tbl;
  for (const row of elements(tbl, 'w:tr').reverse()) {
    const cells = elements(row.xml, 'w:tc');
    const first = paragraphText(cells[0]?.xml ?? '').trim();
    const spec = first === PRICE_TABLE.lineRow.first ? PRICE_TABLE.lineRow.cells : first === PRICE_TABLE.totalRow.first ? PRICE_TABLE.totalRow.cells : null;
    if (!spec) continue;
    let rowXml = row.xml;
    for (const [i, cell] of [...cells.entries()].reverse()) {
      const marker = spec[i];
      if (!marker) continue;
      const p = /<w:p\b(?:\s[^>]*)?>[\s\S]*?<\/w:p>/.exec(cell.xml);
      if (!p) continue;
      const text = paragraphText(p[0]).trim();
      const next = text ? (replaceAllInParagraph(p[0], text, { value: marker }).xml) : setEmptyParagraphText(p[0], marker);
      const cellXml = cell.xml.replace(p[0], next);
      rowXml = rowXml.slice(0, cell.start) + cellXml + rowXml.slice(cell.end);
    }
    out = out.slice(0, row.start) + rowXml + out.slice(row.end);
    counts.set(-1, (counts.get(-1) ?? 0) + 1);
  }
  return out;
}

/** Cópia marcada a partir dos bytes do original. */
export function markTemplate(bytes: Uint8Array, kind: TemplateKind): { bytes: Uint8Array; report: MarkReport } {
  const pkg = DocxPackage.open(bytes);
  // Corpo, cabeçalhos e rodapés; uma regra conta como aplicada se valeu em alguma parte.
  const counts = new Map<string, number>();
  let priceTable = false;
  pkg.transform((xml, part) => {
    const r = markDocumentXml(xml, kind);
    for (const a of r.report.applied) counts.set(a.rule, (counts.get(a.rule) ?? 0) + a.count);
    if (part === 'word/document.xml') priceTable = !r.report.missing.includes('tabela de preços');
    return r.xml;
  });
  const applied = [...counts].map(([rule, count]) => ({ rule, count }));
  const missing = [...applied.filter((a) => !a.count).map((a) => a.rule), ...(kind === 'PC' && !priceTable ? ['tabela de preços'] : [])];
  return { bytes: pkg.toBytes(), report: { applied, missing } };
}
