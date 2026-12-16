import { describe, expect, it } from 'vitest';
import type { ClimatePointView, ClimateView, MonthlyClimate, OfferControlRecord, ProjectField } from '../../core/api/api.types';
import { bars, climateSource, commentSource, fileStatus, filesInScope, monthNames, offerSource, scopeColumns } from './project';

const monthly: MonthlyClimate[] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, rainMm: i === 0 ? 220 : i === 5 ? null : 20, gustMs: 10 + i, years: 5 }));
const wb = { extractionId: '1', fileId: '7', fileName: 'Calculo LT R2.xlsm', path: '2 - Estudo de Custo/Calculo LT R2.xlsm', revision: 'R2', extractedAt: '2026-11-30T10:00:00Z' };
const point: ClimatePointView = {
  id: '1', origin: 'route', documentId: '9', label: 'LT 500 kV Teste.kmz', latitude: -18.5, longitude: -40, axisName: 'Structure Centerline Tour', axisLengthKm: 111.2,
  municipalities: null, historyId: '3', distanceKm: 3.2, attemptedAt: '2026-11-30T12:00:00Z', error: null,
  history: { id: '3', provider: 'open-meteo', latitude: -18.5, longitude: -40, gridLatitude: -18.45, gridLongitude: -40.03, elevation: 300, startDate: '2021-01-01', endDate: '2025-12-31', monthly, fetchedAt: '2026-11-30T12:00:00Z' },
  critical: { rain: [1], gust: [10, 11, 12] }, comparison: [], comment: { text: 'Os meses críticos…', coincidences: [] },
};
const view = {
  provider: { name: 'open-meteo', label: 'Open-Meteo · API de histórico', historyUrl: '' }, period: { start: '2021-01-01', end: '2025-12-31' }, years: 5,
  candidates: [], selection: null, municipalities: { names: [], origin: null }, workbook: wb, startDate: { value: '2026-05-31', source: 'Info&Cond!U16' },
  windows: [{ phase: 'stringing', firstMonth: 9, lastMonth: 14, from: '2027-01', to: '2027-06', monthsOfYear: [1, 2, 3, 4, 5, 6], sheets: ['CR1'], startRef: 'CR1!F90', endRef: 'CR1!G95' }],
  commentUnavailable: null, points: [point], pending: null, callsToday: 1, dailyLimit: 10000,
} as ClimateView;

describe('página do projeto', () => {
  it('escopo em três colunas', () => {
    const f = (key: string, column: ProjectField['column']): ProjectField => ({ key, section: 'scope', label: key, status: 'filled', value: 'x', reason: null, source: null, column });
    const cols = scopeColumns([f('a', 'contractor'), f('b', 'client_supply'), f('c', 'excluded'), f('d', 'contractor'), { ...f('e', undefined), section: 'general' }]);
    expect(cols.map((c) => [c.title, c.items.map((i) => i.key)])).toEqual([['Contratada', ['a', 'd']], ['Fornecimento do cliente', ['b']], ['Excluído', ['c']]]);
  });

  it('barras mensais: altura pelo maior valor, mês sem dado e meses críticos', () => {
    const b = bars(monthly, 'rainMm', [1]);
    expect(b[0]).toMatchObject({ label: 'jan', text: '220', height: 100, critical: true });
    expect(b[1]).toMatchObject({ height: 9, critical: false });
    expect(b[5]).toMatchObject({ text: '—', height: 0 });
    expect(monthNames([12, 1, 11])).toBe('jan, nov e dez');
  });

  it('origem do clima: API com o ponto, a grade, a distância e o período', () => {
    expect(climateSource(view, point)).toMatchObject({
      kind: 'api', provider: 'Open-Meteo · API de histórico', value: 'Chuva e rajada mensais, 2021–2025',
      point: '-18,5000; -40,0000 (grade -18,4500; -40,0300) no meio do eixo de LT 500 kV Teste.kmz · ponto da grade a 3,2 km do eixo',
      period: '01/01/2021 a 31/12/2025 · média mensal de 5 anos · consulta de 30/11/2026',
    });
  });

  it('origem do comentário: meses críticos e células do cronograma', () => {
    const s = commentSource(view, point);
    expect(s.kind).toBe('calculated');
    if (s.kind !== 'calculated') return;
    expect(s.terms.map((t) => [t.name, t.value, t.source.kind === 'workbook' ? `${t.source.sheet}!${t.source.cell}` : t.source.kind])).toEqual([
      ['Meses críticos de chuva (150 mm ou mais)', 'jan', 'api'],
      ['Meses de maior rajada', 'out, nov e dez', 'api'],
      ['Início do cronograma', '31/05/2026', 'Info&Cond!U16'],
      ['lançamento de cabos · início', 'mês 9', 'CR1!F90'],
      ['lançamento de cabos · fim', 'mês 14', 'CR1!G95'],
    ]);
  });

  it('linha do Controle de Ofertas como origem', () => {
    const r = { source: 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx · PROGRAMACIÓN!A2081', status: 'PRESENTADA' } as OfferControlRecord;
    expect(offerSource(r, '2026-11-28T20:30:07Z')).toMatchObject({ kind: 'workbook', sheet: 'PROGRAMACIÓN', cell: 'A2081', revision: 'importado em 28/11/2026', file: { path: 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx' } });
  });

  it('situação dos arquivos e arquivos do lote', () => {
    expect(fileStatus({ state: 'unchanged', analysisStatus: 'out_of_scope' })).toEqual({ label: 'Fora da análise', tag: 'tag-outline' });
    expect(fileStatus({ state: 'changed', analysisStatus: 'analyzed' })).toEqual({ label: 'Alterado · reanalisado', tag: 'tag-accent' });
    expect(fileStatus({ state: 'new', analysisStatus: 'pending' }).label).toBe('Novo · a analisar');
    expect(fileStatus({ state: 'new', analysisStatus: 'analyzed' }).label).toBe('Analisado');
    // Não anexado à proposta: sem análise, em vez de "a analisar" (add-proposal-documents).
    expect(fileStatus({ state: 'new', analysisStatus: 'pending', attached: false })).toEqual({ label: 'Sem análise', tag: 'tag-outline' });
    expect(fileStatus({ state: 'changed', analysisStatus: 'pending', attached: false }).label).toBe('Alterado · sem análise');
    expect(fileStatus({ state: 'new', analysisStatus: 'pending', attached: true }).label).toBe('Novo · a analisar');
    const files = [{ path: '4 - Estudo de Custo/Lote 04/a.xlsx' }, { path: '4 - Estudo de Custo/Lote 02 (AXIA)/b.xlsx' }] as never[];
    expect(filesInScope(files, 'Lote 04')).toHaveLength(1);
    expect(filesInScope(files, '')).toHaveLength(2);
  });
});
