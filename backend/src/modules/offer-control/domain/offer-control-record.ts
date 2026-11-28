/** Registro da aba PROGRAMACIÓN do Controle de Ofertas: uma linha por revisão entregue. */
export interface OfferControlRecord {
  /** Chave estável: ano | código | data (ou texto da data) | ordem entre os iguais. */
  key: string;
  year: number;
  codeText: string | null;
  codeNumber: number | null;
  codeSuffix: string | null;
  area: string | null;
  client: string | null;
  project: string | null;
  deliveryDate: string | null;
  deliveryDateText: string | null;
  presentationYear: number | null;
  estimatedValue: number | null;
  valueText: string | null;
  notes: string | null;
  status: string | null;
  currentFlag: number | null;
  rowNumber: number;
  source: string;
}

/** Campos comparados para saber se um registro mudou entre duas importações. */
export const COMPARED_FIELDS = ['year', 'codeText', 'codeNumber', 'codeSuffix', 'area', 'client', 'project', 'deliveryDate', 'deliveryDateText',
  'presentationYear', 'estimatedValue', 'valueText', 'notes', 'status', 'currentFlag'] as const;

/** Texto da célula, com quebras de linha como "\n" e espaços das pontas removidos. */
export function cellText(v: unknown): string | null {
  if (v == null) return null;
  const t = String(v).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n').trim();
  return t || null;
}

/** "70-2" → 70 e "2"; "26A" → 26 e "A"; 50 → 50; "XXX" → sem número. */
export function decomposeCode(v: unknown): { text: string | null; number: number | null; suffix: string | null } {
  if (typeof v === 'number' && Number.isFinite(v)) return { text: String(v), number: Math.trunc(v), suffix: Number.isInteger(v) ? null : String(v).split('.')[1] };
  const t = cellText(v);
  if (!t) return { text: null, number: null, suffix: null };
  const m = /^0*(\d+)\s*[-/. ]?\s*(.*)$/.exec(t);
  if (!m) return { text: t, number: null, suffix: null };
  return { text: t, number: Number(m[1]), suffix: m[2].trim() || null };
}

/** Data de entrega: a data já convertida do número de série, ou a primeira data dd/mm/aaaa de um texto. */
export function parseDeliveryDate(isoFromSerial: string | null, raw: unknown): { date: string | null; text: string | null } {
  if (isoFromSerial) return { date: isoFromSerial, text: null };
  const t = cellText(raw);
  if (!t) return { date: null, text: null };
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  return { date: m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null, text: t };
}

/** Data do nome do arquivo ("… - 2026.11.26.xlsx"). */
export function dateInFileName(name: string): string | null {
  const m = /(\d{4})[.\-_](\d{2})[.\-_](\d{2})/.exec(name);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export const OFFER_CONTROL_FILE_RE = /CONTROLE DE OFERTAS.*\.xlsx$/i;

/** Conta novos, atualizados e inalterados entre os registros atuais e os do arquivo importado. */
export function compareImport(existing: Map<string, Pick<OfferControlRecord, (typeof COMPARED_FIELDS)[number]>>, incoming: OfferControlRecord[]) {
  let added = 0, updated = 0, unchanged = 0;
  for (const r of incoming) {
    const e = existing.get(r.key);
    if (!e) added++;
    else if (COMPARED_FIELDS.some((k) => (e[k] ?? null) !== (r[k] ?? null))) updated++;
    else unchanged++;
  }
  return { added, updated, unchanged };
}
