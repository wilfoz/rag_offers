import { describe, expect, it } from 'vitest';
import { buildDashboard, money, type DashboardData } from '../../../src/modules/proposal-dashboard/domain/dashboard.js';

const wb = { extractionId: '1', fileId: '7', fileName: 'Calculo LT R2.xlsm', path: '2 - Estudo de Custo/Calculo LT R2.xlsm', revision: 'R2', extractedAt: '2026-11-30T10:00:00Z' };
const g = (line: number | null, name: string, netCost: number | null, sale: number | null, row: number, errors: Record<string, string> | null = null) => {
  const sh = line === null ? 'RT' : `R${line}`;
  return { line, name, kind: name === 'TOTAL EPC' ? 'total' : 'item', netCost, sale, source: { net_cost: `${sh}!D${row}`, sale: `${sh}!S${row}` }, errors };
};
const ind = (sheet: string, key: string, value: number | string | null, source: string, line: number | null = null, error: string | null = null) => ({ sheet, line, key, value, source, error });
const months = (values: number[]) => values.map((value, i) => ({ number: i + 1, date: `2027-${String(i + 1).padStart(2, '0')}-01`, value }));

const base: DashboardData = {
  workbook: wb,
  lines: [{ number: 1, name: 'Trecho 1', lengthKm: 100, lengthSource: 'R1!D48' }, { number: 2, name: 'Trecho 2', lengthKm: 0, lengthSource: 'R2!D48' }],
  groups: [
    g(null, 'PRELIMINARES', 2_000_000, 3_000_000, 30), g(null, 'PATIOS Y ALMACENES', 10_000_000, 14_000_000, 32), g(null, 'MONTAJE TORRES', 20_000_000, 28_000_000, 34),
    g(null, 'TENDIDO', 30_000_000, 42_000_000, 35), g(null, 'SUBTOTAL SERVICIOS', 100_000_000, 140_000_000, 36), g(null, 'TOTAL EPC', 101_000_000, 141_000_000, 42),
    g(1, 'PRELIMINARES', 1_000_000, 1_500_000, 30), g(1, 'TOTAL EPC', 60_000_000, 84_000_000, 42), g(1, 'TENDIDO', 20_000_000, null, 35, { sale: '#REF!' }),
    g(2, 'PRELIMINARES', 1_000_000, 1_500_000, 30),
  ],
  indicators: [
    ind('BDI', 'contract_sale', 141_000_000, 'BDI!F2'), ind('BDI', 'gross_margin_pct', 0.196, 'BDI!E19'), ind('BDI', 'final_bdi_pct', 0.082, 'BDI!E40'),
    ind('BDI', 'final_bdi', 11_562_000, 'BDI!F40'), ind('BDI', 'service_taxes', 6_900_000, 'BDI!F14'), ind('BDI', 'service_taxes_pct', 0.049, 'BDI!E14'),
    ind('K', 'target_margin', null, 'K!O45', null, '#N/A'), ind('K', 'target_margin', 0.15, 'K!E45', 1),
    ind('RT', 'length_km', 150, 'RT!D47'), ind('RT', 'total_cost_per_km', 1_040_000, 'RT!G50'), ind('RT', 'total_sale_per_km', 1_460_000, 'RT!H50'),
    ind('R1', 'erection_per_t', 5611, 'R1!L85', 1), ind('R1', 'stringing_per_km', 242_114, 'R1!L87', 1),
  ],
  towers: [
    ind('Torres', 'total', 200, 'Torres!J7', 1), ind('Torres', 'total_weight_t', 2000, 'Torres!O7', 1),
    ind('Torres', 'total', 0, 'Torres!J8', 2), ind('Torres', 'total_weight_t', 0, 'Torres!O8', 2),
  ],
  activities: [
    { line: 1, group: 'OBRAS CIVILES', subgroup: 'ACCESOS', name: 'CAMINOS DE ACCESO', unit: 'km', quantity: 100, totalCost: 3_000_000, sale: 4_000_000, kind: 'item', source: { total_cost: 'S1!Q20', sale: 'S1!AG20', quantity: 'S1!E20' } },
    { line: 1, group: 'OBRAS CIVILES', subgroup: 'FUNDACIONES TIPO PILA / INSUMOS', name: 'Concreto', unit: 'm3', quantity: 5000, totalCost: 4_000_000, sale: 5_600_000, kind: 'item', source: { total_cost: 'S1!Q40', sale: 'S1!AG40', quantity: 'S1!E40' } },
    { line: 1, group: 'OBRAS CIVILES', subgroup: 'FUNDACIONES TIPO PILA', name: 'PREPARACION Y CONCRETADO DE PILAS', unit: 'torre', quantity: 196, totalCost: 4_000_000, sale: 5_600_000, kind: 'item', source: { total_cost: 'S1!Q44', sale: 'S1!AG44', quantity: 'S1!E44' } },
    { line: 1, group: 'LANZAMIENTO DE CABLES', subgroup: null, name: 'ENGRAPADO SUSPENSIONES', unit: 'fase', quantity: 945, totalCost: 985_451, sale: 1_371_222, kind: 'item', source: { total_cost: 'S1!Q147', sale: 'S1!AG147', quantity: 'S1!E147' } },
  ],
  schedule: [
    { line: 1, sheet: 'CR1', section: 'OBRAS CIVILES', group: 'FUNDACIONES', subgroup: 'Fundaciones tipo pila', name: 'Preparación y concretado de pilas', unit: 'torre', quantity: 196, crews: 2, startMonth: 4, endMonth: 8, source: { quantity: 'CR1!J70', crews: 'CR1!A73:A74', startMonth: 'CR1!F74', endMonth: 'CR1!G74' } },
    { line: 1, sheet: 'CR1', section: 'TENDIDO DE CABLES', group: 'TENDIDO DE CABLES', subgroup: '', name: 'Engrapado de conductores', unit: 'torre', quantity: 189, crews: 1, startMonth: 11, endMonth: 13, source: { quantity: 'CR1!J150' } },
    { line: 1, sheet: 'CR1', section: 'OBRAS CIVILES', group: 'ACCESOS', subgroup: '', name: 'Accesos a las torres', unit: 'km', quantity: 100, crews: 2, startMonth: 3, endMonth: 5, source: {} },
    { line: 1, sheet: 'CR1', section: 'OBRAS CIVILES', group: 'FUNDACIONES', subgroup: '', name: 'Compactación suelo cemento', unit: 'torre', quantity: 16, crews: 0, startMonth: null, endMonth: null, source: {} },
  ],
  disbursement: [
    { line: null, section: 'COSTE', name: 'TOTAL', total: 100, totalSource: 'DT!J47', months: months([0, 0.5, 0.5, 0]), monthsSource: 'DT!M47:P47' },
    { line: null, section: 'VENTA', name: 'TOTAL', total: 140, totalSource: 'DT!J51', months: months([0, 0.25, 0.75, 0]), monthsSource: 'DT!M51:P51' },
  ],
  histogram: [
    { line: null, block: 'labor_by_activity', name: 'OBRAS CIVILES', months: months([0, 10, 20, 0]), source: 'HT!D639:BK639' },
    { line: null, block: 'labor_by_activity', name: 'TENDIDO DE CABLES', months: months([0, 0, 5, 0]), source: 'HT!D641:BK641' },
    { line: null, block: 'total_labor', name: 'Total de mão de obra', months: months([0, 10, 25, 0]), source: 'HT!D636:BK636' },
    { line: null, block: 'equipment', name: 'CAMINHAO', months: months([0, 1, 2, 0]), source: 'HT!D231:BK231' },
    { line: null, block: 'equipment', name: 'GUINDASTE', months: months([0, 0, 0, 0]), source: 'HT!D232:BK232' },
  ],
};

const view = (key: string) => buildDashboard(base).views.find((v) => v.key === key)!;

describe('dashboard da proposta', () => {
  it('financeiros do projeto: venda de BDI, custo neto de RT, margem com o alvo padrão quando K está com erro', () => {
    const f = Object.fromEntries(view('project').financial.map((i) => [i.key, i]));
    expect(f.sale).toMatchObject({ display: 'R$ 141,0 mi', source: { kind: 'workbook', sheet: 'BDI', cell: 'F2' } });
    expect(f.cost).toMatchObject({ display: 'R$ 101,0 mi', source: { sheet: 'RT', cell: 'D42' } });
    expect(f.margin).toMatchObject({ display: '19,6%', note: 'da aba BDI · alvo 16,0% (padrão)' });
    expect(f.target_margin).toMatchObject({ value: 0.16, source: null, note: 'padrão: a célula da planilha (K!O45) está com erro #N/A' });
    expect(f.bdi).toMatchObject({ display: '8,2%', note: 'final · R$ 11,6 mi' });
    expect(f.taxes).toMatchObject({ display: 'R$ 6,90 mi', note: '4,9% da venda' });
  });

  it('linha: venda e custo de R{n}; margem, BDI e impostos só no projeto; alvo da coluna da linha', () => {
    const f = Object.fromEntries(view('line-1').financial.map((i) => [i.key, i]));
    expect(f.sale).toMatchObject({ display: 'R$ 84,0 mi', source: { sheet: 'R1', cell: 'S42' } });
    expect(f.margin).toMatchObject({ status: 'unavailable', reason: 'só no projeto (aba BDI)', note: 'alvo 15,0% (K)' });
    expect(f.target_margin).toMatchObject({ display: '15,0%', source: { sheet: 'K', cell: 'E45' } });
  });

  it('fluxo de caixa: fração do mês × total e saldo acumulado, só os meses com valor', () => {
    const c = view('project').cashFlow;
    expect(c.months.map((m) => [m.number, m.cost, m.sale, m.balance])).toEqual([[2, 50, 35, -15], [3, 50, 105, 40]]);
    expect(c.source).toMatchObject({ kind: 'calculated' });
    expect(view('line-1').cashFlow).toMatchObject({ status: 'unavailable', reason: 'quadro de custo e venda totais não encontrado em D1' });
  });

  it('unitários: fundações só dos grupos de fundações; montagem e lançamento de R{n} na linha; denominador zero indisponível', () => {
    const u = Object.fromEntries(view('line-1').unit.map((x) => [x.key, x]));
    expect(u.foundations_per_tower.cost).toMatchObject({ value: 40_000, display: 'R$ 40 mil' });
    expect(u.foundations_per_tower.cost.source).toMatchObject({ kind: 'calculated', formula: 'custo dos grupos de fundações ÷ torres' });
    expect(u.erection_per_t.cost).toMatchObject({ display: 'R$ 5.611', source: { sheet: 'R1', cell: 'L85' } });
    expect(u.stringing_per_km.cost).toMatchObject({ display: 'R$ 242 mil' });
    expect(u.stringing_per_km.sale).toMatchObject({ status: 'unavailable', reason: 'Venda de lançamento (R1 "TENDIDO"): erro de fórmula #REF!' });
    expect(u.preliminary_per_km.cost).toMatchObject({ value: 10_000 });
    const l2 = Object.fromEntries(view('line-2').unit.map((x) => [x.key, x]));
    expect(l2.preliminary_per_km.cost).toMatchObject({ status: 'unavailable', reason: 'Extensão L2 igual a zero' });
    expect(l2.foundations_per_tower.cost.status).toBe('unavailable');
    const p = Object.fromEntries(view('project').unit.map((x) => [x.key, x]));
    expect(p.project_per_km.cost).toMatchObject({ display: 'R$ 1,04 mi', source: { sheet: 'RT', cell: 'G50' } });
    expect(p.erection_per_t.cost).toMatchObject({ value: 10_000 }); // RT 20 mi ÷ 2.000 t (linha 2 sem peso)
  });

  it('canteiros: custo, venda e participação na venda de serviços', () => {
    expect(view('project').siteCamps.map((i) => i.display)).toEqual(['R$ 10,0 mi', 'R$ 14,0 mi', '10,0%']);
  });

  it('KPIs: produção = quantidade ÷ (equipes × meses); valores unitários da atividade de S{n}; sem equipe, sem produção', () => {
    const k = view('line-1').kpis;
    expect(k.map((x) => x.name)).toEqual(['Preparación y concretado de pilas', 'Engrapado de conductores', 'Compactación suelo cemento']);
    expect(k[0].production).toMatchObject({ value: 19.6, display: '19,6 torre/equipe/mês' });
    expect(k[0].unitCost).toMatchObject({ display: 'R$ 20 mil/torre' });
    expect(k[1]).toMatchObject({ matched: 'ENGRAPADO SUSPENSIONES', months: 3 });
    expect(k[1].unitCost.display).toBe('R$ 1.043/fase');
    expect(k[2].production).toMatchObject({ status: 'unavailable', reason: 'sem equipe no cronograma' });
    expect(k[2].unitCost).toMatchObject({ status: 'unavailable', reason: 'sem correspondência em S1' });
  });

  it('histograma: pessoas por fase e equipamentos em quantidade, nos meses com valor', () => {
    const h = view('project').histogram;
    expect(h).toMatchObject({ status: 'ok', unit: 'pessoas e equipamentos (quantidade)' });
    expect(h.months.map((m) => m.number)).toEqual([2, 3]);
    expect(h.phases.map((p) => [p.name, p.values])).toEqual([['OBRAS CIVILES', [10, 20]], ['TENDIDO DE CABLES', [0, 5]]]);
    expect(h.total!.values).toEqual([10, 25]);
    expect(h.equipment.map((e) => e.name)).toEqual(['CAMINHAO']);
    expect(view('line-1').histogram).toMatchObject({ status: 'unavailable', reason: 'histograma vazio em H1' });
  });

  it('formato dos valores em reais', () => {
    expect([money(510_000_000), money(1_040_000), money(242_114), money(5611)]).toEqual(['R$ 510,0 mi', 'R$ 1,04 mi', 'R$ 242 mil', 'R$ 5.611']);
  });
});
