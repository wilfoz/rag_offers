// Agregação mensal do histórico diário e meses críticos (climate-history).

export interface DailySeries {
  time: string[];
  precipitationMm: (number | null)[];
  gustMs: (number | null)[];
}

export interface MonthlyClimate {
  month: number;
  /** Chuva média mensal: soma do mês, média dos anos com o mês completo. */
  rainMm: number | null;
  /** Rajada máxima média: máximo diário do mês, média dos anos. */
  gustMs: number | null;
  years: number;
}

/** Os últimos `years` anos civis completos antes de `today` (AAAA-MM-DD). */
export function lastFullYears(today: Date, years: number): { start: string; end: string } {
  const last = today.getUTCFullYear() - 1;
  return { start: `${last - years + 1}-01-01`, end: `${last}-12-31` };
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * Médias por mês do ano. Um mês de um ano só entra na chuva se tiver todos os dias com dado (soma incompleta
 * subestimaria a chuva); na rajada, entra com algum dado.
 */
export function aggregateMonthly(d: DailySeries): MonthlyClimate[] {
  const byYm = new Map<string, { y: number; m: number; rain: number; rainDays: number; gust: number | null }>();
  d.time.forEach((t, i) => {
    const [y, m] = t.split('-').map(Number);
    const k = `${y}-${m}`;
    const e = byYm.get(k) ?? { y, m, rain: 0, rainDays: 0, gust: null };
    const p = d.precipitationMm[i], g = d.gustMs[i];
    if (typeof p === 'number' && Number.isFinite(p)) { e.rain += p; e.rainDays++; }
    if (typeof g === 'number' && Number.isFinite(g)) e.gust = e.gust === null ? g : Math.max(e.gust, g);
    byYm.set(k, e);
  });
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const entries = [...byYm.values()].filter((e) => e.m === month);
    const rains = entries.filter((e) => e.rainDays === daysIn(e.y, e.m)).map((e) => e.rain);
    const gusts = entries.map((e) => e.gust).filter((g): g is number => g !== null);
    return {
      month,
      rainMm: rains.length ? round(rains.reduce((s, x) => s + x, 0) / rains.length, 1) : null,
      gustMs: gusts.length ? round(gusts.reduce((s, x) => s + x, 0) / gusts.length, 1) : null,
      years: Math.max(rains.length, gusts.length),
    };
  });
}

/** Limite da classe "abundante" da aba Precip. */
export const CRITICAL_RAIN_MM = 150;
export const CRITICAL_GUST_MONTHS = 3;

/** Meses críticos: chuva média de 150 mm ou mais; os 3 meses de maior rajada (empates incluídos). */
export function criticalMonths(monthly: MonthlyClimate[]): { rain: number[]; gust: number[] } {
  const rain = monthly.filter((m) => m.rainMm !== null && m.rainMm >= CRITICAL_RAIN_MM).map((m) => m.month);
  const gusts = monthly.filter((m) => m.gustMs !== null).sort((a, b) => b.gustMs! - a.gustMs!);
  const cut = gusts[CRITICAL_GUST_MONTHS - 1]?.gustMs ?? null;
  const gust = cut === null ? gusts.map((m) => m.month) : gusts.filter((m) => m.gustMs! >= cut).map((m) => m.month);
  return { rain, gust: gust.sort((a, b) => a - b) };
}

export const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "janeiro, fevereiro e março" */
export function monthList(months: number[]): string {
  const n = months.map((m) => MONTH_NAMES[m - 1]);
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}
