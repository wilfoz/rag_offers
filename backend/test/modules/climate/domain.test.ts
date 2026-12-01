import { describe, expect, it } from 'vitest';
import { axisCoordinates } from '../../../src/modules/documents/domain/route.js';
import { centroid, distanceToPolylineKm, parseMunicipality, pointAlong } from '../../../src/modules/climate/domain/geo.js';
import { aggregateMonthly, criticalMonths, lastFullYears, monthList, type MonthlyClimate } from '../../../src/modules/climate/domain/monthly-climate.js';
import { compareWithPrecip, rainBand, spanishMonth } from '../../../src/modules/climate/domain/precip-comparison.js';
import { isSuggestedRoute } from '../../../src/modules/climate/domain/route-suggestion.js';
import { overlapComment, phaseOf, phaseWindows } from '../../../src/modules/climate/domain/schedule-overlap.js';

const months = (rain: (number | null)[], gust: (number | null)[]): MonthlyClimate[] => rain.map((r, i) => ({ month: i + 1, rainMm: r, gustMs: gust[i], years: 5 }));

describe('localização', () => {
  it('eixo do KMZ: linha com nome de eixo, com as coordenadas', () => {
    const kml = `<kml><Document><name>T</name>
      <Placemark><name>Acesso 1</name><LineString><coordinates>-40,-19 -40,-18 -40,-17</coordinates></LineString></Placemark>
      <Placemark><name>Structure Centerline Tour</name><LineString><coordinates>-40.5,-19 -40.5,-18.9</coordinates></LineString></Placemark>
    </Document></kml>`;
    expect(axisCoordinates(kml)).toEqual({ name: 'Structure Centerline Tour', coordinates: [[-40.5, -19], [-40.5, -18.9]] });
    expect(axisCoordinates('<kml><Document><Placemark><Point><coordinates>-40,-19</coordinates></Point></Placemark></Document></kml>')).toBeNull();
  });

  it('ponto no meio do eixo pela extensão e distância ao eixo', () => {
    const axis: [number, number][] = [[-40, -20], [-40, -19], [-40, -17]];
    const mid = pointAlong(axis);
    expect(mid[0]).toBeCloseTo(-40, 6);
    expect(mid[1]).toBeCloseTo(-18.5, 3);
    // 0,1° de longitude a ~18,5° S ≈ 10,6 km.
    expect(distanceToPolylineKm([-39.9, -18.5], axis)).toBeCloseTo(10.56, 1);
    expect(distanceToPolylineKm([-40, -18], axis)).toBeCloseTo(0, 6);
    expect(centroid([[-40, -20], [-42, -18]])).toEqual([-41, -19]);
  });

  it('município com UF', () => {
    expect(parseMunicipality('Fundão/ES')).toEqual({ name: 'Fundão', state: 'Espírito Santo' });
    expect(parseMunicipality('Viana - ES')).toEqual({ name: 'Viana', state: 'Espírito Santo' });
    expect(parseMunicipality('Medeiros Neto (BA)')).toEqual({ name: 'Medeiros Neto', state: 'Bahia' });
    expect(parseMunicipality('Iaciara')).toEqual({ name: 'Iaciara', state: null });
  });

  it('sugestão de traçados: eixo de LT; acessos, canteiros e licenciamento fora', () => {
    const c = (name: string, path: string, axisName: string | null, axisRule: 'name' | 'longest' | null, km: number | null) =>
      isSuggestedRoute({ documentId: '1', name, path, axisName, axisRule, axisLengthKm: km });
    expect(c('ABLT-MNDJNE2-PLA-M-LLLI-0001-1F_TRECHO 1.kmz', 'KZM TRAÇADO/ABLT-MNDJNE2-PLA-M-LLLI-0001-1F_TRECHO 1.kmz', 'Structure Centerline Tour', 'name', 178.6)).toBe(true);
    expect(c('CRB_LT 500 kV Chapadão - Rio Brilhante C1 - R3.kmz', '02. Traçados/CRB_LT 500 kV Chapadão - Rio Brilhante C1 - R3.kmz', 'kml_40', 'longest', 336.7)).toBe(true);
    expect(c('Acessos_MND-JNE2.kmz', 'ACESSOS/Acessos_MND-JNE2.kmz', 'Linha 538', 'longest', 79.4)).toBe(false);
    expect(c('IF_IBAMA_V4_Proj_Executivo.kmz', 'Meio Ambiente/IF_IBAMA_V4_Proj_Executivo.kmz', 'LT 500 kV João Neiva 2 - Viana 2', 'name', 75.7)).toBe(false);
    expect(c('R5_Ofício MME.kmz', 'Documentos do Cliente/R5_Ofício MME.kmz', '1A', 'longest', 52.4)).toBe(false);
    expect(c('Canteiros.kml', 'KMZ CANTEIROS/Canteiros.kml', null, null, null)).toBe(false);
  });
});

describe('histórico mensal', () => {
  it('últimos 5 anos civis completos', () => {
    expect(lastFullYears(new Date('2026-11-30T12:00:00Z'), 5)).toEqual({ start: '2021-01-01', end: '2025-12-31' });
  });

  it('chuva: soma do mês, média dos anos com o mês completo; rajada: máximo do mês, média dos anos', () => {
    const time: string[] = [], rain: (number | null)[] = [], gust: (number | null)[] = [];
    for (const y of [2022, 2023]) {
      for (let d = 1; d <= 31; d++) { time.push(`${y}-01-${String(d).padStart(2, '0')}`); rain.push(y === 2022 ? 10 : 20); gust.push(d === 15 ? (y === 2022 ? 18 : 22) : 5); }
      for (let d = 1; d <= 28; d++) { time.push(`${y}-02-${String(d).padStart(2, '0')}`); rain.push(y === 2023 && d === 3 ? null : 1); gust.push(null); }
    }
    const m = aggregateMonthly({ time, precipitationMm: rain, gustMs: gust });
    expect(m[0]).toEqual({ month: 1, rainMm: 465, gustMs: 20, years: 2 });
    // Fevereiro de 2023 tem um dia sem dado: só 2022 entra na chuva; sem rajada.
    expect(m[1]).toEqual({ month: 2, rainMm: 28, gustMs: null, years: 1 });
    expect(m[2]).toEqual({ month: 3, rainMm: null, gustMs: null, years: 0 });
  });

  it('meses críticos: chuva de 150 mm ou mais e as 3 maiores rajadas', () => {
    const m = months([220, 180, 150, 90, 40, 10, 5, 8, 30, 100, 149, 200], [12, 11, 10, 10, 11, 12, 14, 16, 16, 13, 12, 12]);
    expect(criticalMonths(m)).toEqual({ rain: [1, 2, 3, 12], gust: [7, 8, 9] });
    expect(monthList([7, 8, 9])).toBe('julho, agosto e setembro');
  });
});

describe('comparação com a aba Precip', () => {
  it('faixas do texto da classe', () => {
    expect(rainBand('Lluvia leve (50 mm - 100 mm)')).toEqual({ min: 50, max: 100 });
    expect(rainBand('Seca (< 50 mm)')).toEqual({ min: null, max: 50 });
    expect(rainBand('Lluvia muy abundante (> 200 mm)')).toEqual({ min: 200, max: null });
    expect(rainBand('Lluvia')).toBeNull();
    expect(spanishMonth('Septiembre')).toBe(9);
    expect(spanishMonth('Enero')).toBe(1);
  });

  it('mês destacado quando o histórico cai fora da faixa da linha', () => {
    const m = months([120, 40, ...Array(10).fill(null)], Array(12).fill(null));
    const rows = compareWithPrecip(m, [
      { line: 1, month: 1, text: 'Lluvia leve (50 mm - 100 mm)', source: 'Precip!D7' },
      { line: 2, month: 1, text: 'Lluvia moderada (100 mm - 150 mm)', source: 'Precip!E7' },
      { line: 1, month: 2, text: 'Seca (< 50 mm)', source: 'Precip!D8' },
      { line: 1, month: 3, text: 'Seca (< 50 mm)', source: 'Precip!D9' },
    ]);
    expect(rows[0].lines.map((c) => [c.line, c.differs])).toEqual([[1, true], [2, false]]);
    expect(rows[1].lines.map((c) => c.differs)).toEqual([false]);
    expect(rows[2].lines.map((c) => c.differs)).toEqual([null]);
  });
});

describe('comentário com o cronograma', () => {
  const acts = [
    { line: 1, sheet: 'CR1', section: 'OBRAS CIVILES', startMonth: 4, endMonth: 9 },
    { line: 1, sheet: 'CR1', section: 'MONTAJE DE TORRES', startMonth: 6, endMonth: 11 },
    { line: 2, sheet: 'CR2', section: 'TENDIDO DE CABLES', startMonth: 9, endMonth: 14 },
    { line: 1, sheet: 'CR1', section: 'COMISIONAMIENTO', startMonth: 12, endMonth: 14 },
  ];

  it('fases no calendário a partir do início do cronograma', () => {
    expect(phaseOf('TENDIDO DE CABLES')).toBe('stringing');
    expect(phaseOf('COMISIONAMIENTO')).toBeNull();
    const w = phaseWindows('2026-05-31', acts);
    expect(w.map((x) => [x.phase, x.from, x.to, x.monthsOfYear])).toEqual([
      ['civil', '2026-08', '2027-01', [1, 8, 9, 10, 11, 12]],
      ['erection', '2026-10', '2027-03', [1, 2, 3, 10, 11, 12]],
      ['stringing', '2027-01', '2027-06', [1, 2, 3, 4, 5, 6]],
    ]);
  });

  it('lançamento em meses de vento: aponta a coincidência e os meses', () => {
    const c = overlapComment({ rain: [11, 12], gust: [2, 7, 8] }, phaseWindows('2026-05-31', acts));
    expect(c.coincidences).toEqual([
      { kind: 'rain', phase: 'civil', months: [11, 12] },
      { kind: 'gust', phase: 'erection', months: [2] },
      { kind: 'gust', phase: 'stringing', months: [2] },
    ]);
    expect(c.text).toContain('Os meses críticos de chuva (novembro e dezembro) coincidem com obras civis (CR1, meses 4 a 9 do cronograma: ago/2026 a jan/2027) em novembro e dezembro.');
    expect(c.text).toContain('lançamento de cabos (CR2, meses 9 a 14 do cronograma: jan/2027 a jun/2027) em fevereiro');
  });

  it('sem coincidência e sem mês crítico de chuva', () => {
    const c = overlapComment({ rain: [], gust: [7] }, phaseWindows('2026-05-31', acts));
    expect(c.text).toContain('Nenhum mês tem chuva média de 150 mm ou mais.');
    expect(c.text).toContain('Os meses de maior rajada (julho) não coincidem com montagem de torres');
    expect(c.coincidences).toEqual([]);
  });
});
