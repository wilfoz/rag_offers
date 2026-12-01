// Comentário que cruza os meses críticos de chuva e de vento com as atividades do cronograma (CR{n}).
import { MONTH_SHORT, monthList } from './monthly-climate.js';

export type Phase = 'civil' | 'erection' | 'stringing';

export const PHASE_LABEL: Record<Phase, string> = { civil: 'obras civis', erection: 'montagem de torres', stringing: 'lançamento de cabos' };

/** Seção do cronograma → fase; seções fora das três fases não entram no comentário. */
export function phaseOf(section: string): Phase | null {
  const t = section.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (/OBRAS? CIVI|FUNDAC|EXCAVAC/.test(t)) return 'civil';
  if (/MONTAJE/.test(t)) return 'erection';
  if (/TENDIDO|LANZAMIENTO/.test(t)) return 'stringing';
  return null;
}

export interface ScheduleActivity {
  line: number; sheet: string; section: string; startMonth: number | null; endMonth: number | null;
  /** Células do mês de início e de fim ("CR1!F61"). */
  source?: { startMonth?: string; endMonth?: string };
}

export interface PhaseWindow {
  phase: Phase;
  /** Meses do cronograma (1 = mês do início). */
  firstMonth: number; lastMonth: number;
  /** "2026-08" */
  from: string; to: string;
  /** Meses do ano (1 a 12) cobertos pela fase. */
  monthsOfYear: number[];
  sheets: string[];
  /** Célula do primeiro mês e do último mês da fase. */
  startRef: string | null; endRef: string | null;
}

const ym = (start: { y: number; m: number }, offset: number) => {
  const idx = start.y * 12 + (start.m - 1) + offset;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
};
const fmt = (x: { y: number; m: number }) => `${x.y}-${String(x.m).padStart(2, '0')}`;
export const shortYm = (s: string) => { const [y, m] = s.split('-').map(Number); return `${MONTH_SHORT[m - 1]}/${y}`; };

/** Janela de cada fase no calendário: o mês 1 do cronograma é o mês da data de início (AAAA-MM-DD). */
export function phaseWindows(startDate: string, activities: ScheduleActivity[]): PhaseWindow[] {
  const [y, m] = startDate.split('-').map(Number);
  const start = { y, m };
  const out: PhaseWindow[] = [];
  for (const phase of ['civil', 'erection', 'stringing'] as Phase[]) {
    const acts = activities.filter((a) => phaseOf(a.section) === phase && a.startMonth !== null && a.endMonth !== null);
    if (!acts.length) continue;
    const first = acts.reduce((m, a) => (a.startMonth! < m.startMonth! ? a : m));
    const last = acts.reduce((m, a) => (a.endMonth! > m.endMonth! ? a : m));
    const firstMonth = Math.max(1, Math.floor(first.startMonth!));
    const lastMonth = Math.ceil(last.endMonth!);
    const months = new Set<number>();
    for (let k = firstMonth; k <= lastMonth && months.size < 12; k++) months.add(ym(start, k - 1).m);
    out.push({
      phase, firstMonth, lastMonth, from: fmt(ym(start, firstMonth - 1)), to: fmt(ym(start, lastMonth - 1)),
      monthsOfYear: [...months].sort((a, b) => a - b), sheets: [...new Set(acts.map((a) => a.sheet))].sort(),
      startRef: first.source?.startMonth ?? null, endRef: last.source?.endMonth ?? null,
    });
  }
  return out;
}

export interface OverlapComment { text: string; coincidences: { kind: 'rain' | 'gust'; phase: Phase; months: number[] }[] }

const sheetsText = (s: string[]) => (s.length > 1 ? `${s[0]} a ${s[s.length - 1]}` : s[0]);
const windowText = (w: PhaseWindow) => `${PHASE_LABEL[w.phase]} (${sheetsText(w.sheets)}, meses ${w.firstMonth} a ${w.lastMonth} do cronograma: ${shortYm(w.from)} a ${shortYm(w.to)})`;

/** Chuva contra obras civis; rajada contra montagem e lançamento de cabos. */
export function overlapComment(critical: { rain: number[]; gust: number[] }, windows: PhaseWindow[]): OverlapComment {
  const parts: string[] = [];
  const coincidences: OverlapComment['coincidences'] = [];
  const check = (kind: 'rain' | 'gust', months: number[], phases: Phase[], what: string) => {
    if (!months.length) { parts.push(kind === 'rain' ? 'Nenhum mês tem chuva média de 150 mm ou mais.' : 'Sem dado de rajada.'); return; }
    const hits: string[] = [];
    const ws = windows.filter((w) => phases.includes(w.phase));
    for (const w of ws) {
      const common = months.filter((m) => w.monthsOfYear.includes(m));
      if (common.length) { hits.push(`${windowText(w)} em ${monthList(common)}`); coincidences.push({ kind, phase: w.phase, months: common }); }
    }
    if (!ws.length) parts.push(`${what} (${monthList(months)}): o cronograma não tem ${phases.map((p) => PHASE_LABEL[p]).join(' nem ')}.`);
    else if (hits.length) parts.push(`${what} (${monthList(months)}) coincidem com ${hits.join('; e com ')}.`);
    else parts.push(`${what} (${monthList(months)}) não coincidem com ${ws.map(windowText).join(' nem com ')}.`);
  };
  check('rain', critical.rain, ['civil'], 'Os meses críticos de chuva');
  check('gust', critical.gust, ['erection', 'stringing'], 'Os meses de maior rajada');
  return { text: parts.join(' '), coincidences };
}
