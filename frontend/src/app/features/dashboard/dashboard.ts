// Dashboard da proposta: funções puras de apresentação (barras do fluxo de caixa e do histograma).
import type { DashboardKpi, DashboardViewData } from '../../core/api/api.types';

export const KPI_FAMILY_LABEL: Record<DashboardKpi['family'], string> = {
  foundations: 'Fundações', erection: 'Montagem de torres', stringing: 'Lançamento de cabos', clamping: 'Grampeação',
};

const mi = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** R$ milhões com uma casa ("12,3"). */
export const millions = (v: number) => mi.format(v / 1e6);
export const integer = (v: number) => int.format(v);

/** "M3 · mar/2027" a partir do número e da data do mês. */
export function monthLabel(m: { number: number; date: string | null }): string {
  if (!m.date) return `M${m.number}`;
  const [y, mo] = m.date.split('-');
  return `M${m.number} · ${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(mo) - 1]}/${y.slice(2)}`;
}

/** Barras do fluxo de caixa: alturas em % do maior valor mensal; saldo negativo destacado. */
export function cashBars(c: DashboardViewData['cashFlow']) {
  const max = Math.max(0, ...c.months.flatMap((m) => [m.cost, m.sale]));
  return c.months.map((m) => ({
    ...m, label: monthLabel(m), costH: max ? (m.cost / max) * 100 : 0, saleH: max ? (m.sale / max) * 100 : 0,
    cost$: millions(m.cost), sale$: millions(m.sale), balance$: millions(m.balance), negative: m.balance < 0,
  }));
}

/** Colunas empilhadas do histograma: segmento de cada fase em % do maior total mensal. */
export function stackedColumns(h: DashboardViewData['histogram']) {
  const totals = h.months.map((_, i) => h.phases.reduce((s, p) => s + (p.values[i] ?? 0), 0));
  const max = Math.max(0, ...totals);
  return h.months.map((m, i) => ({
    label: monthLabel(m), total: h.total?.values[i] ?? totals[i],
    segments: h.phases.map((p, k) => ({ phase: k, name: p.name, value: p.values[i] ?? 0, height: max ? ((p.values[i] ?? 0) / max) * 100 : 0 })).filter((s) => s.value > 0),
  }));
}

/** KPIs agrupados por família, na ordem do protótipo. */
export function kpiGroups(kpis: DashboardKpi[]) {
  return (Object.keys(KPI_FAMILY_LABEL) as DashboardKpi['family'][])
    .map((family) => ({ family, label: KPI_FAMILY_LABEL[family], items: kpis.filter((k) => k.family === family) }))
    .filter((g) => g.items.length);
}
