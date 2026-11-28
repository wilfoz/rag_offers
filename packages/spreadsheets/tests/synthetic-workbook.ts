// Monta planilhas .xlsx mínimas para os testes da extração: números, textos e erros de fórmula (tipo "e").
import { strToU8, zipSync } from 'fflate';

export type FixtureValue = number | string | { error: string };
/** Aba: endereço → valor. */
export type SheetFixture = Record<string, FixtureValue>;

const escapeXml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function sheetXml(cells: SheetFixture): string {
  const rows = new Map<number, [string, FixtureValue][]>();
  for (const [address, v] of Object.entries(cells)) {
    const r = Number(/\d+$/.exec(address)![0]);
    if (!rows.has(r)) rows.set(r, []);
    rows.get(r)!.push([address, v]);
  }
  const body = [...rows.keys()].sort((a, b) => a - b).map((r) => {
    const cs = rows.get(r)!.sort(([a], [b]) => a.length - b.length || a.localeCompare(b)).map(([address, v]) => {
      if (typeof v === 'number') return `<c r="${address}"><v>${v}</v></c>`;
      if (typeof v === 'string') return `<c r="${address}" t="inlineStr"><is><t>${escapeXml(v)}</t></is></c>`;
      return `<c r="${address}" t="e"><f>X</f><v>${escapeXml(v.error)}</v></c>`;
    }).join('');
    return `<row r="${r}">${cs}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

export function buildWorkbook(sheets: Record<string, SheetFixture>, opts: { calcMode?: string } = {}): Uint8Array {
  const names = Object.keys(sheets);
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${
        names.map((n, i) => `<sheet name="${escapeXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029"${opts.calcMode ? ` calcMode="${opts.calcMode}"` : ''}/></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
        names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  };
  names.forEach((n, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sheets[n])); });
  return zipSync(files);
}

/** Aba Datos com as linhas dadas (número, tensão, nome, extensão ELEGIDA). */
export function datosSheet(lines: [number, number, string, number][]): SheetFixture {
  const s: SheetFixture = { B4: 'ID', C4: 'TENSION', D4: 'INSTALACIÓN', G4: 'LONGITUD', G5: 'REFINADA', H5: 'RELATORIO', I5: 'ELEGIDA' };
  for (let n = 1; n <= 10; n++) s[`B${5 + n}`] = n;
  for (const [n, kv, name, km] of lines) { s[`C${5 + n}`] = kv; s[`D${5 + n}`] = name; s[`I${5 + n}`] = km; s[`J${5 + n}`] = 'BA'; s[`K${5 + n}`] = 1; }
  s.B16 = 'Longitud Total';
  return s;
}
