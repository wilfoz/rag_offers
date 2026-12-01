// Comparação do histórico com a classe de chuva mensal adotada na aba Precip da planilha de custo.
import type { MonthlyClimate } from './monthly-climate.js';

const SPANISH_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "Enero" → 1; "Setiembre" também; null fora da lista. */
export function spanishMonth(label: string): number | null {
  const t = label.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const i = SPANISH_MONTHS.indexOf(t === 'setiembre' ? 'septiembre' : t);
  return i < 0 ? null : i + 1;
}

/** Faixa em mm do texto da classe: "(50 mm - 100 mm)", "(< 50 mm)", "(> 200 mm)"; null sem faixa no texto. */
export function rainBand(classText: string): { min: number | null; max: number | null } | null {
  const t = classText.replace(/\s+/g, ' ');
  const range = /\(\s*(\d+(?:[.,]\d+)?)\s*mm\s*[-–a]\s*(\d+(?:[.,]\d+)?)\s*mm\s*\)/i.exec(t);
  if (range) return { min: Number(range[1].replace(',', '.')), max: Number(range[2].replace(',', '.')) };
  const below = /\(\s*<\s*(\d+(?:[.,]\d+)?)\s*mm\s*\)/i.exec(t);
  if (below) return { min: null, max: Number(below[1].replace(',', '.')) };
  const above = /\(\s*>\s*(\d+(?:[.,]\d+)?)\s*mm\s*\)/i.exec(t);
  if (above) return { min: Number(above[1].replace(',', '.')), max: null };
  return null;
}

export interface PrecipClass { line: number; month: number; text: string; source: string }

export interface PrecipComparisonCell { line: number; text: string; source: string; band: { min: number | null; max: number | null } | null; differs: boolean | null }
export interface PrecipComparisonRow { month: number; rainMm: number | null; lines: PrecipComparisonCell[] }

/** Por mês: chuva do histórico e a classe de cada linha; `differs` quando o histórico cai fora da faixa (null sem faixa ou sem dado). */
export function compareWithPrecip(monthly: MonthlyClimate[], classes: PrecipClass[]): PrecipComparisonRow[] {
  const lines = [...new Set(classes.map((c) => c.line))].sort((a, b) => a - b);
  return monthly.map((m) => ({
    month: m.month,
    rainMm: m.rainMm,
    lines: lines.flatMap((line) => {
      const c = classes.find((x) => x.line === line && x.month === m.month);
      if (!c) return [];
      const band = rainBand(c.text);
      const differs = !band || m.rainMm === null ? null : (band.min !== null && m.rainMm < band.min) || (band.max !== null && m.rainMm > band.max);
      return [{ line, text: c.text, source: c.source, band, differs }];
    }),
  }));
}
