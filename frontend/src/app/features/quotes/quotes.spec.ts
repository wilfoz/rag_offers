import { describe, expect, it } from 'vitest';
import type { QuoteFileView, QuoteRankRow } from '../../core/api/api.types';
import { conditions, fmtMoney, rowSource, sortedQuotes } from './quotes';

const q = (over: Partial<QuoteFileView>): QuoteFileView => ({
  id: '1', opportunityId: '1', fileId: '9', path: '8 - Cotações/Recebido/Sondagem/D-GEO/Proposta Rev02.pdf', fileName: 'Proposta Rev02.pdf', category: 'Sondagem',
  supplierFolder: 'D-GEO', lot: 4, supersededBy: null, status: 'extracted', supplier: 'D-GEO', number: '0420-26', date: '2026-10-01', validUntil: null, validityDays: 30,
  currency: 'BRL', taxes: 'included', taxRatePct: null, taxText: null, freight: 'not_informed', freightValue: null, freightText: null, paymentText: null, total: null,
  itemsSum: null, droppedItems: 0, error: null, ...over,
});

describe('cotações', () => {
  it('origem da linha do ranking: arquivo e página', () => {
    const row = { quoted: true, supplier: 'D-GEO', description: 'Sondagem SPT', locator: 'página 3', page: 3 } as QuoteRankRow;
    expect(rowSource(row, q({}))).toMatchObject({ kind: 'document', file: { id: '9' }, location: 'página 3', delivery: 'Cotação 0420-26 de 01/10/2026' });
    expect(rowSource({ ...row, quoted: false }, q({}))).toBeNull();
  });

  it('vigentes primeiro, condições e valores', () => {
    expect(sortedQuotes([q({ id: '1', supplier: 'B', supersededBy: '7' }), q({ id: '2', supplier: 'C' }), q({ id: '3', supplier: 'A' })]).map((x) => x.id)).toEqual(['3', '2', '1']);
    expect(conditions(q({ taxes: 'not_included', taxRatePct: 10, freight: 'not_included', freightValue: 1500 }))).toBe('sem impostos (10%) · frete à parte (1.500,00)');
    expect(fmtMoney(null)).toBe('—');
  });
});
