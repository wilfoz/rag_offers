import { normalizeLabel } from '@rag-ofertas/spreadsheets';

export type OfferResult = 'won' | 'lost' | 'closed' | 'in_progress';

const CLOSED = new Set(['DESESTIMADA', 'DESCARTADA', 'ANULADA', 'PROYECTO PARALIZADO']);

/** Resultado pela situação do registro vigente (decisão de 28/11/2026: quatro classes). */
export function classifyOfferResult(status: string | null): OfferResult {
  const s = normalizeLabel(status ?? '');
  if (s === 'PRESENTADA CONTRATADA') return 'won';
  if (s === 'DENEGADA') return 'lost';
  if (CLOSED.has(s)) return 'closed';
  return 'in_progress';
}
