// Leitura da aba PROGRAMACIÓN do Controle de Ofertas: as colunas são localizadas pelos rótulos do cabeçalho;
// linhas que repetem o cabeçalho são ignoradas.
import { Injectable } from '@nestjs/common';
import { columnLetter, normalizeLabel, openWorkbookReader, serialToIsoDate, type Sheet } from '@rag-ofertas/spreadsheets';
import type { OfferControlWorkbookReader, ParsedOfferControl } from '../application/ports.js';
import { cellText, decomposeCode, parseDeliveryDate, type OfferControlRecord } from '../domain/offer-control-record.js';

export const OFFER_CONTROL_SHEET = 'PROGRAMACIÓN';

/** Campo → rótulos aceitos no cabeçalho (comparação sem acento e sem caixa). */
const COLUMNS = {
  year: ['ANO'],
  code: ['CODIGO'],
  area: ['AREA LIDER', 'AREA'],
  client: ['CLIENTE'],
  project: ['PROYECTO'],
  deliveryDate: ['FECHA DE ENTREGA'],
  presentationYear: ['ANO DE APRESENTACAO'],
  estimatedValue: ['VALOR ESTIMADO', 'VALOR PRESENTADO'],
  notes: ['OBSERVACION'],
  status: ['STATUS'],
  currentFlag: ['FILTRO'],
} as const;
type Column = keyof typeof COLUMNS;
const REQUIRED: Column[] = ['year', 'code', 'client', 'project', 'deliveryDate', 'status'];

export function parseOfferControlSheet(sheet: Sheet, fileName: string): ParsedOfferControl {
  // Cabeçalho: primeira linha com ANO e CODIGO.
  let header = -1;
  for (const r of sheet.rows()) {
    const labels = sheet.row(r).map((c) => (typeof c.v === 'string' ? normalizeLabel(c.v) : ''));
    if (labels.includes('ANO') && labels.includes('CODIGO')) { header = r; break; }
  }
  if (header < 0) throw new Error(`Cabeçalho (ANO, CODIGO) não encontrado na aba ${OFFER_CONTROL_SHEET}`);
  const col: Partial<Record<Column, number>> = {};
  for (const x of sheet.row(header)) {
    if (typeof x.v !== 'string') continue;
    const t = normalizeLabel(x.v);
    for (const [field, labels] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
      if (col[field] == null && labels.some((l) => t === l)) col[field] = x.c;
    }
  }
  const missing = REQUIRED.filter((c) => col[c] == null);
  if (missing.length) throw new Error(`Colunas não encontradas no cabeçalho da aba ${OFFER_CONTROL_SHEET}: ${missing.join(', ')}`);
  const v = (r: number, field: Column) => (col[field] != null ? sheet.value(r, col[field]!) : undefined);
  const records: OfferControlRecord[] = [];
  const repeatedHeaders: number[] = [];
  const seen = new Map<string, number>();
  for (const r of sheet.rows()) {
    if (r <= header) continue;
    if (normalizeLabel(sheet.text(r, col.year!)) === 'ANO') { repeatedHeaders.push(r); continue; }
    const year = v(r, 'year');
    if (typeof year !== 'number' || !Number.isInteger(year)) continue;
    const code = decomposeCode(v(r, 'code'));
    const rawDate = v(r, 'deliveryDate');
    const date = parseDeliveryDate(serialToIsoDate(rawDate), rawDate);
    const base = `${year}|${code.text ?? ''}|${date.date ?? date.text ?? ''}`;
    const order = (seen.get(base) ?? 0) + 1;
    seen.set(base, order);
    const value = v(r, 'estimatedValue');
    const flag = v(r, 'currentFlag');
    const presentation = v(r, 'presentationYear');
    records.push({
      key: `${base}|${order}`, year, codeText: code.text, codeNumber: code.number, codeSuffix: code.suffix,
      area: cellText(v(r, 'area')), client: cellText(v(r, 'client')), project: cellText(v(r, 'project')),
      deliveryDate: date.date, deliveryDateText: date.text,
      presentationYear: typeof presentation === 'number' ? presentation : null,
      estimatedValue: typeof value === 'number' && Number.isFinite(value) ? value : null,
      valueText: typeof value === 'number' ? null : cellText(value),
      notes: cellText(v(r, 'notes')), status: cellText(v(r, 'status'))?.toUpperCase() ?? null,
      currentFlag: typeof flag === 'number' ? flag : null,
      rowNumber: r, source: `${fileName} · ${OFFER_CONTROL_SHEET}!A${r}`,
    });
  }
  const columns = Object.fromEntries(Object.entries(col).map(([k, c]) => [k, columnLetter(c as number)]));
  return { records, columns, headerRow: header, repeatedHeaders };
}

@Injectable()
export class SpreadsheetOfferControlReader implements OfferControlWorkbookReader {
  read(content: Uint8Array, fileName: string): ParsedOfferControl {
    const wb = openWorkbookReader(content);
    const name = wb.sheetNames.find((x) => normalizeLabel(x) === normalizeLabel(OFFER_CONTROL_SHEET));
    if (!name) throw new Error(`A planilha não tem a aba ${OFFER_CONTROL_SHEET}: não parece o Controle de Ofertas`);
    const sheet = wb.read({ [name]: { rows: 20000, cols: 12 } })[name];
    return parseOfferControlSheet(sheet, fileName);
  }
}
