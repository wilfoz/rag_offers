import type { QuoteFileView, QuoteRankRow, QuoteStatus, QuotesView } from '../../core/api/api.types';
import type { DocumentSource } from '../../core/source-panel/source';

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  pending: 'A extrair', queued: 'Na fila', extracting: 'Extraindo', extracted: 'Extraída', no_prices: 'Sem preços', no_text: 'Sem texto', failed: 'Falhou',
};

const money = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtMoney = (v: number | null | undefined) => (v === null || v === undefined ? '—' : money.format(v));

/** "N PDFs de M fornecedores" do cabeçalho. */
export const headerCount = (v: QuotesView) => `${v.counts.current} cotações vigentes de ${v.counts.suppliers} fornecedores`;

/** Origem de uma linha do ranking: o arquivo da cotação e a página do item. */
export function rowSource(row: QuoteRankRow, quote: QuoteFileView | undefined): DocumentSource | null {
  if (!quote || !row.quoted) return null;
  return {
    kind: 'document', title: `Item cotado · ${row.supplier}`, value: row.description ?? '', file: { id: quote.fileId, path: quote.path },
    location: row.locator ?? (row.page !== null ? `página ${row.page}` : 'página não identificada'),
    delivery: [quote.number ? `Cotação ${quote.number}` : null, quote.date ? `de ${quote.date.split('-').reverse().join('/')}` : null].filter(Boolean).join(' ') || null,
  };
}

/** Cotações vigentes (não superadas) primeiro; dentro delas, por fornecedor. */
export const sortedQuotes = (list: QuoteFileView[]) =>
  [...list].sort((a, b) => Number(!!a.supersededBy) - Number(!!b.supersededBy) || a.supplier.localeCompare(b.supplier, 'pt-BR') || a.fileName.localeCompare(b.fileName, 'pt-BR'));

/** Condição de impostos e frete, em texto. */
export function conditions(q: QuoteFileView): string {
  const tax = q.taxes === 'included' ? 'com impostos' : q.taxes === 'not_included' ? `sem impostos${q.taxRatePct !== null ? ` (${q.taxRatePct}%)` : ''}` : 'impostos não informados';
  const freight = q.freight === 'included' ? 'frete incluso' : q.freight === 'not_included' ? `frete à parte${q.freightValue !== null ? ` (${fmtMoney(q.freightValue)})` : ''}` : 'frete não informado';
  return `${tax} · ${freight}`;
}
