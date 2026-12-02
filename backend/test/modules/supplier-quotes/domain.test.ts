import { describe, expect, it } from 'vitest';
import { validateGroups } from '../../../src/modules/supplier-quotes/domain/normalization.js';
import { currentRevisions, familyKey, inScope, quoteLocation, quoteRevision } from '../../../src/modules/supplier-quotes/domain/quote-files.js';
import { itemsSum, numbersIn, valueAppears, verifyItems } from '../../../src/modules/supplier-quotes/domain/quote-extraction.js';
import { isExpired, rankItem, supplierTotals, sumMismatch, validityDate, type MatchedItem, type QuoteHeader } from '../../../src/modules/supplier-quotes/domain/ranking.js';
import { canonicalUnit, priceFactor } from '../../../src/modules/supplier-quotes/domain/units.js';

describe('cotações recebidas', () => {
  it('categoria, fornecedor e lote pelo caminho; enviados e contratos ficam de fora', () => {
    expect(quoteLocation('8 - Cotações e Contratos/Proposta/Recebido/Sondagem/D-GEO/0420-26 - Elecnor - Lote 4 - Proposta - Rev01.pdf'))
      .toEqual({ category: 'Sondagem', supplier: 'D-GEO', lot: 4 });
    expect(quoteLocation('8 - Cotações e Contratos/Fornecimentos/LOTE 4/HUBBELL/05.10.2026 R1/2609084 ELECNOR R1.pdf'))
      .toEqual({ category: 'Fornecimentos', supplier: 'HUBBELL', lot: 4 });
    expect(quoteLocation('3 - Cotações/3.2 - Recebido/SAE-14052026/Proposta SAE 6743-20508 F.pdf')).toEqual({ category: 'Geral', supplier: 'SAE-14052026', lot: null });
    expect(quoteLocation('8 - Cotações e Contratos/Proposta/Enviado/Sondagem/Termo de Referência.pdf')).toBeNull();
    expect(quoteLocation('8 - Cotações e Contratos/Contratos/Capital GEO/BM/BM-02.pdf')).toBeNull();
    expect(quoteLocation('8 - Cotações e Contratos/Proposta/Equalização de propostas 004-2026.xlsx')).toBeNull();
    expect(quoteLocation('4 - Estudo de Custo/Lote 04/x.pdf')).toBeNull();
  });

  it('revisão vigente por família; cópia " (1)" e revisões no nome', () => {
    expect(quoteRevision('0420-26 - Elecnor - Lote 4 - Proposta - Rev02.pdf')).toBe(2);
    expect(quoteRevision('CG-1006-26_R01 - ELECNOR DO BRASIL - LOTE 04 (MS-GO-PR ).pdf')).toBe(1);
    expect(quoteRevision('T-337-26 Rev.00.pdf')).toBe(0);
    expect(quoteRevision('Proposta Comercial 2412108 - INCOTEP.pdf')).toBe(-1);
    expect(familyKey('Proposta 071026-01IB (1).pdf')).toBe(familyKey('Proposta 071026-01IB.pdf'));
    const f = (id: string, name: string, modifiedAt = '2026-10-01') => ({ id, path: `8 - Cotações e Contratos/Proposta/Recebido/Sondagem/D-GEO/${name}`, name, modifiedAt, hash: null });
    const r = currentRevisions([f('1', '0420-26 - Elecnor - Lote 4 - Proposta.pdf'), f('2', '0420-26 - Elecnor - Lote 4 - Proposta - Rev02.pdf'), f('3', '0420-26 - Elecnor - Lote 4 - Proposta - Rev01.pdf')]);
    expect(r.filter((x) => !x.supersededBy).map((x) => x.file.id)).toEqual(['2']);
    expect(r.filter((x) => x.supersededBy).map((x) => x.supersededBy)).toEqual(['2', '2']);
  });

  it('mesmo nome em lotes diferentes não é revisão: cada lote tem a sua vigente', () => {
    const g = (id: string, lot: number) => ({ id, path: `8 - Cotações e Contratos/Fornecimentos/LOTE ${lot}/ELETRO LUMINAR/ELECNOR - PROPOSTA COMERCIAL.pdf`, name: 'ELECNOR - PROPOSTA COMERCIAL.pdf', modifiedAt: '2026-12-01', hash: null });
    const r = currentRevisions([g('4', 4), g('7', 7)]);
    expect(r.filter((x) => !x.supersededBy).map((x) => x.file.id).sort()).toEqual(['4', '7']);
  });

  it('lote do escopo', () => {
    expect(inScope(4, 'Lote 04')).toBe(true);
    expect(inScope(7, 'Lote 04')).toBe(false);
    expect(inScope(null, 'Lote 04')).toBe(true);
    expect(inScope(2, '')).toBe(true);
  });
});

describe('unidades', () => {
  it('converte tonelada e quilograma; recusa grandezas diferentes', () => {
    expect(canonicalUnit('Ton')?.unit).toBe('t');
    expect(priceFactor('t', 'kg')).toBe(0.001);
    expect(priceFactor('kg', 't')).toBe(1000);
    expect(priceFactor('km', 'm')).toBe(0.001);
    expect(priceFactor('kg', 'm')).toBeNull();
    expect(canonicalUnit('Kml')?.unit).toBe('km');
    expect(priceFactor('diária', 'dia')).toBe(1);
    expect(priceFactor('caixa', 'un')).toBeNull();
  });
});

describe('extração', () => {
  it('números em formato brasileiro e americano; item sem o preço na página é descartado', () => {
    expect(numbersIn('R$ 1.234,56 e 2,345.67')).toEqual(expect.arrayContaining([1234.56, 2345.67]));
    expect(valueAppears(1234.56, 'Total: R$ 1.234,56')).toBe(true);
    expect(valueAppears(1234.56, 'Total: R$ 1.243,56')).toBe(false);
    const pages = [{ page: 1, locator: 'página 1', text: 'Furo SPT  15,00 m   R$ 180,00' }, { page: 2, locator: 'página 2', text: 'Mobilização  R$ 12.500,00' }];
    const r = verifyItems([
      { description: 'Sondagem SPT', unit: 'm', quantity: 15, unitPrice: 180, totalPrice: 2700, page: 1 },
      { description: 'Mobilização', unit: 'vb', quantity: 1, unitPrice: 12500, totalPrice: 12500, page: 1 },
      { description: 'Inventado', unit: 'un', quantity: 1, unitPrice: 999, totalPrice: 999, page: null },
    ], pages);
    expect(r.items.map((i) => i.description)).toEqual(['Sondagem SPT']);
    expect(r.dropped).toBe(2);
    expect(itemsSum([{ description: 'a', unit: null, quantity: 2, unitPrice: 10, totalPrice: null, page: 1 }, { description: 'b', unit: null, quantity: null, unitPrice: null, totalPrice: 5, page: 1 }])).toBe(25);
  });
});

describe('normalização', () => {
  const items = [
    { id: 'i1', supplier: 'A', description: 'Cabo 3/8" EHS', unit: 'kg', quantity: 1000 },
    { id: 'i2', supplier: 'B', description: 'Cordoalha 3/8 EHS', unit: 't', quantity: 1 },
    { id: 'i3', supplier: 'C', description: 'Cabo 3/8 EHS', unit: 'rolo', quantity: 2 },
  ];
  it('fator de unidade e associação incerta sem conversão', () => {
    const { groups, dropped } = validateGroups([{ name: 'Cabo de aço 3/8" EHS', unit: 'kg', items: [{ id: 'i1', confidence: 'high' }, { id: 'i2', confidence: 'high' }, { id: 'i3', confidence: 'high' }, { id: 'i9', confidence: 'high' }] }], items);
    expect(dropped).toBe(1);
    expect(groups[0].matches).toEqual([
      { itemId: 'i1', factor: 1, confidence: 'high', reason: null },
      { itemId: 'i2', factor: 0.001, confidence: 'high', reason: null },
      { itemId: 'i3', factor: 1, confidence: 'low', reason: 'unidade "rolo" sem conversão para "kg"' },
    ]);
  });
});

describe('ranking', () => {
  const q = (id: string, supplier: string, over: Partial<QuoteHeader> = {}): QuoteHeader => ({
    id, supplier, fileId: id, path: `${supplier}.pdf`, date: '2026-10-01', validUntil: null, validityDays: 30, taxes: 'included', taxRatePct: null, taxText: null,
    freight: 'included', freightValue: null, freightText: null, currency: 'BRL', total: null, itemsSum: null, ...over,
  });
  const m = (quoteId: string, compareItemId: string, unitPrice: number, factor = 1, quantity = 10): MatchedItem => ({
    quoteId, itemId: `${quoteId}-${compareItemId}`, compareItemId, description: compareItemId, unit: 'kg', quantity, unitPrice, totalPrice: unitPrice * quantity, page: 1, locator: 'página 1', factor,
  });
  const quotes = [q('A', 'Fornecedor A'), q('B', 'Fornecedor B', { taxes: 'not_included', taxRatePct: 10, freight: 'not_included', freightValue: 50 }), q('C', 'Fornecedor C', { taxes: 'not_informed', validityDays: 10 })];
  const matches = [m('A', 'cabo', 12), m('B', 'cabo', 10), m('C', 'cabo', 11.5), m('A', 'isolador', 100), m('B', 'isolador', 90)];
  const items = [{ id: 'cabo', name: 'Cabo', unit: 'kg' }, { id: 'isolador', name: 'Isolador', unit: 'un' }];

  it('três cotações em ordem crescente na base; quem não cotou fica "Não cotado"', () => {
    const r = rankItem(items[0], quotes, matches, '2026-10-05');
    expect(r.map((x) => [x.position, x.supplier, x.basis])).toEqual([[1, 'Fornecedor B', 11], [2, 'Fornecedor C', 11.5], [3, 'Fornecedor A', 12]]);
    expect(r[0].notes).toContain('impostos somados (10%)');
    expect(r[1].notes).toContain('impostos não informados');
    const iso = rankItem(items[1], quotes, matches, '2026-10-05');
    expect(iso[2]).toMatchObject({ supplier: 'Fornecedor C', quoted: false, notes: ['não cotado'] });
  });

  it('total por fornecedor: frete informado somado, parcial e vencida', () => {
    const t = supplierTotals(items, quotes, matches, '2026-10-20');
    const c = t.find((x) => x.quoteId === 'C')!;
    expect(c).toMatchObject({ partial: true, expired: true, items: 1, of: 2 });
    expect(c.warnings).toEqual(expect.arrayContaining(['total parcial: 1 item(ns) não cotado(s)', 'validade vencida']));
    const b = t.find((x) => x.quoteId === 'B')!;
    expect(b.freight).toBe(50);
    expect(b.total).toBeCloseTo(10 * 11 + 90 * 10 * 1.1 + 50);
    expect(validityDate(quotes[0])).toBe('2026-10-31');
    expect(isExpired(quotes[0], '2026-11-01')).toBe(true);
    expect(sumMismatch(1010, 1000)).toBe(true);
    expect(sumMismatch(1004, 1000)).toBe(false);
  });
});
