// Comparação das cotações (add-supplier-quote-ranking): base de comparação de cada item, ranking por item, total por
// fornecedor e avisos. Nada é estimado: imposto ou frete que a cotação não informa vira aviso, não valor.

export type Condition = 'included' | 'not_included' | 'not_informed';

export interface QuoteHeader {
  id: string; supplier: string; fileId: string; path: string; date: string | null; validUntil: string | null; validityDays: number | null;
  taxes: Condition; taxRatePct: number | null; taxText: string | null; freight: Condition; freightValue: number | null; freightText: string | null;
  currency: string | null; total: number | null; itemsSum: number | null;
}

export interface MatchedItem {
  quoteId: string; itemId: string; compareItemId: string; description: string; unit: string | null; quantity: number | null;
  unitPrice: number | null; totalPrice: number | null; page: number | null; locator: string | null;
  /** Preço por unidade de comparação = preço unitário × fator. */
  factor: number;
}

export interface CompareItem { id: string; name: string; unit: string | null }

export interface RankRow {
  position: number | null; quoteId: string; supplier: string; itemId: string | null; description: string | null;
  price: number | null; taxes: number | null; basis: number | null; quantity: number | null; total: number | null;
  page: number | null; locator: string | null; notes: string[]; quoted: boolean;
}

export interface SupplierTotal {
  quoteId: string; supplier: string; items: number; of: number; itemsTotal: number; freight: number | null; total: number;
  /** Total informado na cotação (ou a soma dos itens extraídos, sem ele), para comparar com o dos itens associados. */
  quoted: number | null;
  partial: boolean; expired: boolean; validUntil: string | null; warnings: string[];
}

/** Data de validade: a informada, ou a data da cotação mais o prazo em dias. */
export function validityDate(q: Pick<QuoteHeader, 'validUntil' | 'date' | 'validityDays'>): string | null {
  if (q.validUntil) return q.validUntil;
  if (!q.date || q.validityDays == null) return null;
  const d = new Date(`${q.date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + q.validityDays);
  return d.toISOString().slice(0, 10);
}

export const isExpired = (q: Pick<QuoteHeader, 'validUntil' | 'date' | 'validityDays'>, today: string) => {
  const v = validityDate(q);
  return v !== null && v < today;
};

/** Diferença entre a soma dos itens e o total informado acima de 0,5%. */
export function sumMismatch(itemsSum: number | null, total: number | null): boolean {
  if (itemsSum === null || total === null || total === 0) return false;
  return Math.abs(itemsSum - total) / Math.abs(total) > 0.005;
}

/** Observações de condição de uma cotação (impostos e frete). */
export function conditionNotes(q: QuoteHeader): string[] {
  const out: string[] = [];
  if (q.taxes === 'not_informed') out.push('impostos não informados');
  else if (q.taxes === 'not_included') out.push(q.taxRatePct !== null ? `impostos somados (${q.taxRatePct.toLocaleString('pt-BR')}%)` : 'impostos não incluídos, alíquota não informada');
  if (q.freight === 'not_informed') out.push('frete não informado');
  else if (q.freight === 'not_included') out.push(q.freightValue !== null ? 'frete informado à parte' : 'frete não incluído');
  return out;
}

/** Base de um item: preço na unidade de comparação, mais impostos quando não incluídos e a alíquota é informada. */
export function basisOf(item: MatchedItem, q: QuoteHeader): { price: number | null; taxes: number | null; basis: number | null } {
  if (item.unitPrice === null) return { price: null, taxes: null, basis: null };
  const price = item.unitPrice * item.factor;
  const taxes = q.taxes === 'not_included' && q.taxRatePct !== null ? price * (q.taxRatePct / 100) : q.taxes === 'included' ? 0 : null;
  return { price, taxes, basis: price + (taxes ?? 0) };
}

/** Ranking de um item: cotados em ordem crescente da base; quem não cotou no fim, como "Não cotado". */
export function rankItem(item: CompareItem, quotes: QuoteHeader[], matches: MatchedItem[], today: string): RankRow[] {
  const quoted: RankRow[] = [];
  const missing: RankRow[] = [];
  for (const q of quotes) {
    // Mais de um item da mesma cotação no mesmo item de comparação: vale o de menor base (os demais aparecem nas notas).
    const mine = matches.filter((m) => m.quoteId === q.id && m.compareItemId === item.id);
    if (!mine.length) {
      missing.push({ position: null, quoteId: q.id, supplier: q.supplier, itemId: null, description: null, price: null, taxes: null, basis: null, quantity: null, total: null, page: null, locator: null, notes: ['não cotado'], quoted: false });
      continue;
    }
    const rows = mine.map((m) => ({ m, b: basisOf(m, q) })).sort((a, b) => (a.b.basis ?? Infinity) - (b.b.basis ?? Infinity));
    const { m, b } = rows[0];
    const notes = [...conditionNotes(q)];
    if (rows.length > 1) notes.push(`${rows.length} linhas da cotação neste item`);
    if (isExpired(q, today)) notes.push('validade vencida');
    if (b.basis === null) notes.push('sem preço unitário');
    quoted.push({
      position: null, quoteId: q.id, supplier: q.supplier, itemId: m.itemId, description: m.description, price: b.price, taxes: b.taxes, basis: b.basis,
      quantity: m.quantity, total: m.totalPrice, page: m.page, locator: m.locator, notes, quoted: true,
    });
  }
  quoted.sort((a, b) => (a.basis ?? Infinity) - (b.basis ?? Infinity));
  let pos = 0;
  for (const r of quoted) if (r.basis !== null) r.position = ++pos;
  return [...quoted, ...missing];
}

/** Total por fornecedor na categoria: itens cotados, frete informado, parcial e vencida. */
export function supplierTotals(items: CompareItem[], quotes: QuoteHeader[], matches: MatchedItem[], today: string): SupplierTotal[] {
  return quotes.map((q) => {
    const rows = items.map((i) => rankItem(i, [q], matches, today)[0]).filter((r) => r.quoted);
    const itemsTotal = rows.reduce((s, r) => s + (r.total !== null && r.basis !== null && r.price ? r.total * (r.basis / r.price) : 0), 0);
    const freight = q.freight === 'not_included' && q.freightValue !== null ? q.freightValue : null;
    const warnings = conditionNotes(q);
    const partial = rows.length < items.length;
    if (partial) warnings.push(`total parcial: ${items.length - rows.length} item(ns) não cotado(s)`);
    const expired = isExpired(q, today);
    if (expired) warnings.push('validade vencida');
    if (sumMismatch(q.itemsSum, q.total)) warnings.push('soma dos itens difere do total da cotação');
    return { quoteId: q.id, supplier: q.supplier, items: rows.length, of: items.length, itemsTotal, freight, total: itemsTotal + (freight ?? 0), quoted: q.total ?? q.itemsSum, partial, expired, validUntil: validityDate(q), warnings };
  }).sort((a, b) => Number(a.partial) - Number(b.partial) || a.total - b.total);
}
