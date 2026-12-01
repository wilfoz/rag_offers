import { describe, expect, it } from 'vitest';
import type { DashboardKpi, DashboardViewData } from '../../core/api/api.types';
import { cashBars, kpiGroups, millions, monthLabel, stackedColumns } from './dashboard';

describe('dashboard', () => {
  it('fluxo de caixa: alturas pelo maior mês e saldo negativo destacado', () => {
    const bars = cashBars({ status: 'ok', reason: null, source: null, months: [
      { number: 2, date: '2027-02-01', cost: 50e6, sale: 35e6, balance: -15e6 },
      { number: 3, date: '2027-03-01', cost: 50e6, sale: 100e6, balance: 35e6 },
    ] });
    expect(bars.map((b) => [b.label, b.costH, b.saleH, b.balance$, b.negative])).toEqual([
      ['M2 · fev/27', 50, 35, '-15,0', true],
      ['M3 · mar/27', 50, 100, '35,0', false],
    ]);
    expect(millions(510e6)).toBe('510,0');
    expect(monthLabel({ number: 7, date: null })).toBe('M7');
  });

  it('histograma empilhado por fase, em % do maior total', () => {
    const h = {
      status: 'ok', reason: null, unit: 'pessoas', months: [{ number: 1, date: '2027-01-01' }, { number: 2, date: '2027-02-01' }],
      phases: [{ name: 'OBRAS CIVILES', values: [10, 20], source: null }, { name: 'TENDIDO', values: [0, 20], source: null }],
      total: { name: 'Total', values: [12, 41], source: null }, equipment: [],
    } as unknown as DashboardViewData['histogram'];
    const c = stackedColumns(h);
    expect(c[0]).toMatchObject({ total: 12, segments: [{ name: 'OBRAS CIVILES', height: 25 }] });
    expect(c[1].segments.map((s) => s.height)).toEqual([50, 50]);
  });

  it('KPIs agrupados na ordem do protótipo', () => {
    const k = (family: DashboardKpi['family'], name: string) => ({ family, name }) as DashboardKpi;
    expect(kpiGroups([k('clamping', 'a'), k('foundations', 'b'), k('foundations', 'c')]).map((g) => [g.label, g.items.length])).toEqual([['Fundações', 2], ['Grampeação', 1]]);
  });
});
