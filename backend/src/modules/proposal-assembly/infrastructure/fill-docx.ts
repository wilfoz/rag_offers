// Preenchimento de um template marcado: troca cada {{marcador}} pelo valor ou pela pendência destacada, repete a
// tabela de características por linha (PT) e a linha de preços por linha (PC), e lista o que ficou pendente.
import type { TemplateFiller } from '../application/ports.js';
import type { AssemblyField, FillInput, FillResult, FilledField } from '../domain/field-map.js';
import { DocxPackage } from '../../../shared/infrastructure/docx/docx-package.js';
import { elements, mapParagraphs, replaceInParagraph } from '../../../shared/infrastructure/docx/ooxml.js';

export const pendingText = (label: string) => `[PENDENTE: ${label}]`;

/** Troca os marcadores de um trecho de XML pelos campos dados; registra o uso de cada um. */
function fillXml(xml: string, fields: Map<string, AssemblyField>, line: number | null, used: Map<string, FilledField>): string {
  if (!fields.size) return xml;
  // Só os marcadores deste conjunto de campos; os demais ficam para outra passada ou para a varredura final.
  const known = new RegExp('\\{\\{(' + [...fields.keys()].join('|') + ')\\}\\}');
  return mapParagraphs(xml, (p, text) => {
    if (!known.test(text)) return p;
    // Marcador sozinho no parágrafo e valor com várias linhas (lista de linhas de transmissão): um parágrafo por
    // linha, com a mesma formatação, para manter um item de lista por valor.
    const alone = new RegExp(`^${known.source}$`).exec(text.trim());
    const single = alone ? fields.get(alone[1]) : undefined;
    if (single?.value?.includes('\n')) {
      used.set(`${single.key}|${line ?? ''}`, { key: single.key, label: single.label, line, status: 'filled', value: single.value, reason: null, source: single.source });
      return single.value.split('\n').map((v) => replaceInParagraph(p, known, { value: v }) ?? p).join('');
    }
    let out = p;
    for (let i = 0; i < 50; i++) {
      const next = replaceInParagraph(out, known, (m) => {
        const key = known.exec(m)![1];
        const f = fields.get(key)!;
        used.set(`${key}|${line ?? ''}`, { key, label: f.label, line, status: f.value ? 'filled' : 'pending', value: f.value, reason: f.reason, source: f.source });
        return f.value ? { value: f.value } : { value: pendingText(f.label), highlight: true };
      });
      if (next === null) break;
      out = next;
    }
    return out;
  });
}

const byKey = (list: AssemblyField[]) => new Map(list.map((f) => [f.key, f]));

/** Preenche o corpo (com as repetições), os cabeçalhos e os rodapés. */
export function fillTemplate(bytes: Uint8Array, input: FillInput): FillResult {
  const pkg = DocxPackage.open(bytes);
  const used = new Map<string, FilledField>();
  const common = byKey(input.common);
  pkg.transform((xml, part) => {
    let doc = xml;
    if (part === 'word/document.xml') {
      // Tabela de características: uma cópia preenchida por linha de transmissão.
      const charTable = elements(doc, 'w:tbl').find((t) => paragraphTextOf(t.xml).includes('{{line_name}}'));
      if (charTable) {
        const copies = input.lines.map((l) => fillXml(charTable.xml, new Map([...common, ...byKey(l.fields)]), l.number, used));
        doc = doc.slice(0, charTable.start) + copies.join('<w:p/>') + doc.slice(charTable.end);
      }
      // Tabela de preços: a linha "LT" repetida por linha de transmissão, mais o total.
      for (const t of elements(doc, 'w:tbl')) {
        const row = elements(t.xml, 'w:tr').find((r) => paragraphTextOf(r.xml).includes('{{price_line_name}}'));
        if (!row) continue;
        const rows = input.prices.lines.map((l) => fillXml(row.xml, byKey(l.fields), l.number, used)).join('');
        let tbl = t.xml.slice(0, row.start) + rows + t.xml.slice(row.end);
        tbl = fillXml(tbl, byKey(input.prices.total), null, used);
        doc = doc.slice(0, t.start) + tbl + doc.slice(t.end);
        break;
      }
    }
    return fillXml(doc, common, null, used);
  });
  // Varredura final: marcador desconhecido, pendência ou "XXX" restante.
  const leftovers: string[] = [];
  for (const part of pkg.textParts()) {
    mapParagraphs(pkg.read(part), (p, text) => {
      const unknown = [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => `marcador {{${m[1]}}} sem campo no mapa`);
      const xs = /X{3,}|x{4,}/.test(text) ? [`texto do template não preenchido: "${text.trim().slice(0, 80)}"`] : [];
      leftovers.push(...unknown, ...xs);
      return p;
    });
  }
  return { bytes: pkg.toBytes(), fields: [...used.values()], leftovers: [...new Set(leftovers)] };
}

export class DocxTemplateFiller implements TemplateFiller {
  fill(bytes: Uint8Array, input: FillInput): FillResult { return fillTemplate(bytes, input); }
}

function paragraphTextOf(xml: string): string {
  const out: string[] = [];
  mapParagraphs(xml, (p, t) => { out.push(t); return p; });
  return out.join('\n');
}
