// Gera a Base_KPIs_Ofertas_Brasil.xlsx no navegador (sem bibliotecas pesadas): XML do Office Open + zip (fflate).
import { zipSync, strToU8 } from 'fflate';
import type { Base, Linha, Oferta } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Col<T = any> { h: string; k: keyof T | ((r: T) => unknown); f?: 'int' | 'pct' | 'dec' | 'wrap'; w?: number }
export interface SheetDef<T = any> { name: string; cols: Col<T>[]; rows: T[] }

const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const colL = (n: number): string => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
// estilos: 0 normal, 1 cabeçalho, 2 inteiro, 3 %, 4 decimal, 5 texto quebra
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0;(#,##0);-"/><numFmt numFmtId="165" formatCode="0.0%;-0.0%;-"/><numFmt numFmtId="166" formatCode="#,##0.00"/></numFmts>
<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/></patternFill></fill></fills>
<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="6"><xf fontId="0"/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"><alignment wrapText="1" vertical="center"/></xf>
<xf fontId="0" numFmtId="164" applyNumberFormat="1"/><xf fontId="0" numFmtId="165" applyNumberFormat="1"/><xf fontId="0" numFmtId="166" applyNumberFormat="1"/><xf fontId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
const FMT: Record<string, number> = { int: 2, pct: 3, dec: 4, wrap: 5 };

function sheetXML(cols: Col[], rows: any[]): string {
  const widths = cols.map((c) => `<col min="${cols.indexOf(c) + 1}" max="${cols.indexOf(c) + 1}" width="${c.w || 14}" customWidth="1"/>`).join('');
  let x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>`;
  x += '<row r="1" ht="30" customHeight="1">' + cols.map((c, j) => `<c r="${colL(j)}1" s="1" t="inlineStr"><is><t>${esc(c.h)}</t></is></c>`).join('') + '</row>';
  rows.forEach((r, i) => {
    x += `<row r="${i + 2}">`;
    cols.forEach((c, j) => {
      const v = typeof c.k === 'function' ? c.k(r) : r[c.k as string]; if (v == null || v === '') return;
      const ref = colL(j) + (i + 2); const s = (c.f && FMT[c.f]) || 0;
      x += typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}" s="${s}"><v>${v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
    });
    x += '</row>';
  });
  x += `</sheetData><autoFilter ref="A1:${colL(cols.length - 1)}${rows.length + 1}"/></worksheet>`;
  return x;
}

export function buildXLSX(sheets: SheetDef[]): Blob {
  const files: Record<string, string> = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXML(s.cols, s.rows); });
  const z: Record<string, Uint8Array> = {}; for (const [k, v] of Object.entries(files)) z[k] = strToU8(v);
  return new Blob([zipSync(z, { level: 6 })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Planilha padrão da base de ofertas */
export function baseToXLSX(base: Base): Blob {
  const of = base.ofertas;
  const div = (a: number | null, b: number | null) => (a != null && b ? a / b : null);
  const ofCols: Col<Oferta>[] = [
    { h: 'Chave', k: 'key', w: 40 }, { h: 'Código', k: 'cod', w: 10 }, { h: 'Origem', k: 'org', w: 16 }, { h: 'Tipo', k: 'tipo', w: 10 }, { h: 'Cliente', k: 'cli', w: 16 },
    { h: 'Projeto / escopo', k: 'proj', w: 34 }, { h: 'Descrição LT', k: 'lt', w: 34 }, { h: 'Natureza', k: 'nat', w: 18 }, { h: 'Revisão', k: (r: Oferta) => 'R' + r.rev, w: 8 }, { h: 'Nº revisões', k: 'nrev', f: 'int', w: 9 },
    { h: 'Data entrega (últ. rev.)', k: 'dt', w: 12 }, { h: 'Fonte da data', k: 'dtsrc', w: 22 }, { h: '1ª entrega', k: 'dt0', w: 12 }, { h: 'REIDI', k: 'reidi', w: 7 },
    { h: 'Extensão (km)', k: 'km', f: 'dec' }, { h: 'Nº torres', k: 'torres', f: 'int' }, { h: 'Peso torres (t)', k: 'ton', f: 'dec' }, { h: 'Prazo obra (meses)', k: 'meses', f: 'int' },
    { h: 'Venda (R$)', k: 'v', f: 'int', w: 16 }, { h: 'Custo total (R$)', k: 'c', f: 'int', w: 16 }, { h: 'Custo EPC c/ impostos (R$)', k: 'epc', f: 'int', w: 16 },
    { h: 'Suprimentos (R$)', k: 'sup', f: 'int' }, { h: 'Serviços (R$)', k: 'serv', f: 'int' }, { h: 'Indiretos (R$)', k: 'ind', f: 'int' }, { h: 'Execução (R$)', k: 'exe', f: 'int' },
    { h: 'Margem', k: 'mg', f: 'pct' }, { h: 'BDI final', k: 'bdi', f: 'pct' }, { h: 'Margem alvo', k: 'alvo', f: 'pct' }, { h: 'Contingência', k: 'cont', f: 'pct' }, { h: 'Fator K', k: 'k', f: 'dec' },
    { h: 'Venda/km (R$)', k: (r: Oferta) => div(r.v, r.km), f: 'int' }, { h: 'Custo/km (R$)', k: (r: Oferta) => div(r.c, r.km), f: 'int' }, { h: '% Suprimentos', k: (r: Oferta) => div(r.sup, r.epc), f: 'pct' },
    { h: 'Status dados', k: 'st', w: 22 }, { h: 'Arquivo fonte', k: 'arq', w: 60 }, { h: 'Caminho', k: 'caminho', w: 60 }, { h: 'Atualizado em', k: 'atualizado', w: 12 },
  ];
  const ofIdx = new Map(of.map((o) => [o.key, o]));
  const lnCols: Col<Linha>[] = [
    { h: 'Código', k: (l: Linha) => ofIdx.get(l.key)?.cod, w: 10 }, { h: 'Cliente', k: (l: Linha) => ofIdx.get(l.key)?.cli, w: 14 }, { h: 'Projeto', k: (l: Linha) => ofIdx.get(l.key)?.proj, w: 30 },
    { h: 'Natureza', k: 'nat', w: 18 }, { h: 'LT', k: 'nome', w: 44 }, { h: 'Tensão (kV)', k: 'kv', f: 'int' }, { h: 'Extensão (km)', k: 'km', f: 'dec' }, { h: 'Nº torres', k: 'tor', f: 'int' },
    { h: 'Supressão (R$/km)', k: 'sup', f: 'int' }, { h: 'Obras civis (R$/torre)', k: 'civ', f: 'int' }, { h: 'Montagem (R$/t)', k: 'mon', f: 'int' }, { h: 'Lançamento (R$/km)', k: 'lan', f: 'int' },
    { h: 'Status dados', k: (l: Linha) => ofIdx.get(l.key)?.st, w: 20 },
  ];
  const leia = [
    { campo: 'Gerado em', valor: new Date().toLocaleString('pt-BR') },
    { campo: 'Fonte', valor: 'Planilhas de cálculo (abas Info&Cond, RT, BDI, Resumen, Ratios coste) da pasta BRA-2026' },
    { campo: 'Ofertas', valor: of.length }, { campo: 'LTs', valor: base.linhas.length },
    { campo: 'Margem', valor: '(Venda − Custo total consolidado) / Venda, conforme aba BDI' },
    { campo: 'Custos unitários', valor: 'Aba Ratios coste: /kml, /torre e "otros" (R$/t). Sem margem. Zero = fora do escopo (em branco).' },
    { campo: 'Data de entrega', valor: 'Última data das pastas "5 - Proposta Entregue"; se a revisão da pasta for anterior à da planilha, usa a data da planilha.' },
  ];
  return buildXLSX([
    { name: 'Ofertas', cols: ofCols, rows: [...of].sort((a, b) => (b.v || 0) - (a.v || 0)) },
    { name: 'Custos unitários LT', cols: lnCols, rows: base.linhas },
    { name: 'Leia-me', cols: [{ h: 'Campo', k: 'campo', w: 20 }, { h: 'Valor', k: 'valor', w: 110, f: 'wrap' }], rows: leia },
  ]);
}
