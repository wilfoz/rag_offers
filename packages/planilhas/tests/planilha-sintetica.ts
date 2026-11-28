// Monta planilhas .xlsx mínimas para os testes da extração: números, textos e erros de fórmula (tipo "e").
import { strToU8, zipSync } from 'fflate';

export type ValorTeste = number | string | { erro: string };
/** Aba: endereço → valor. */
export type AbaTeste = Record<string, ValorTeste>;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function xmlAba(cel: AbaTeste): string {
  const linhas = new Map<number, [string, ValorTeste][]>();
  for (const [e, v] of Object.entries(cel)) {
    const r = Number(/\d+$/.exec(e)![0]);
    if (!linhas.has(r)) linhas.set(r, []);
    linhas.get(r)!.push([e, v]);
  }
  const corpo = [...linhas.keys()].sort((a, b) => a - b).map((r) => {
    const cs = linhas.get(r)!.sort(([a], [b]) => a.length - b.length || a.localeCompare(b)).map(([e, v]) => {
      if (typeof v === 'number') return `<c r="${e}"><v>${v}</v></c>`;
      if (typeof v === 'string') return `<c r="${e}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
      return `<c r="${e}" t="e"><f>X</f><v>${esc(v.erro)}</v></c>`;
    }).join('');
    return `<row r="${r}">${cs}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${corpo}</sheetData></worksheet>`;
}

export function montarPlanilha(abas: Record<string, AbaTeste>, op: { calcMode?: string } = {}): Uint8Array {
  const nomes = Object.keys(abas);
  const arquivos: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${
        nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029"${op.calcMode ? ` calcMode="${op.calcMode}"` : ''}/></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
        nomes.map((_, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  };
  nomes.forEach((n, i) => { arquivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(xmlAba(abas[n])); });
  return zipSync(arquivos);
}

/** Aba Datos com as linhas dadas (número, tensão, nome, extensão ELEGIDA). */
export function datos(linhas: [number, number, string, number][]): AbaTeste {
  const a: AbaTeste = { B4: 'ID', C4: 'TENSION', D4: 'INSTALACIÓN', G4: 'LONGITUD', G5: 'REFINADA', H5: 'RELATORIO', I5: 'ELEGIDA' };
  for (let n = 1; n <= 10; n++) a[`B${5 + n}`] = n;
  for (const [n, kv, nome, km] of linhas) { a[`C${5 + n}`] = kv; a[`D${5 + n}`] = nome; a[`I${5 + n}`] = km; a[`J${5 + n}`] = 'BA'; a[`K${5 + n}`] = 1; }
  a.B16 = 'Longitud Total';
  return a;
}
