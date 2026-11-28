import type { ExtractionReview, ExtractionSummary } from '../../core/api/api.types';
import { extractionState, initialLoadNote, reviewRows, splitSourceRef } from './extraction-review';

const summary = (o: Partial<ExtractionSummary> = {}): ExtractionSummary => ({
  lines: [
    { number: 1, voltageKv: 525, name: 'Rio Brilhante – Sarandi', lengthKm: 307.492, lengthSource: 'R1', source: 'R1!D48' },
    { number: 2, voltageKv: 525, name: 'Chapadão – Rio Brilhante', lengthKm: 336.621, lengthSource: 'R2', source: 'R2!D48' },
    { number: 3, voltageKv: 525, name: 'Trecho 3', lengthKm: 219, lengthSource: 'R3', source: 'R3!D48' },
  ],
  totalLengthKm: 863.113, voltagesKv: [525], linesSource: 'Datos!B6:B8',
  sheets: { expected: 37, read: 37, missing: [], byAlias: [{ official: 'Condutores', actual: 'Conductores' }], series: [1, 2, 3] },
  formulaErrors: { total: 0, bySheet: {}, byType: {} },
  identification: { status: 'matches', details: [] },
  length: { mismatches: [] }, positionMismatches: [], missingLabels: 0, warnings: [], risks: 114,
  recalculation: { mode: 'auto', confirmable: false, message: 'Não é possível confirmar · valores do último salvamento' },
  ...o,
});
const file = { id: '7', path: '2 - Estudo de Custo/Lote 4.xlsm' };

describe('conferência da extração', () => {
  it('monta as linhas como no protótipo, com a origem das linhas na aba Datos', () => {
    const rows = reviewRows(summary(), file, 'Vigente, com REIDI', '2026-10-30T18:00:00Z');
    expect(rows.map((x) => x.label)).toEqual(['Linhas encontradas', 'Abas lidas', 'Erros de fórmula', 'Identificação', 'Extensão', 'Riscos', 'Planilha recalculada']);
    expect(rows[5].text).toBe('114 riscos em Risk1 a Risk3');
    expect(rows[0].text).toBe('3 linhas · 525 kV · 863,1 km');
    expect(rows[0].source).toMatchObject({ kind: 'workbook', sheet: 'Datos', cell: 'B6:B8', file, revision: 'Vigente, com REIDI' });
    expect(rows[1].text).toBe('37 de 37 previstas · séries 1 a 3');
    expect(rows[1].notes).toEqual(['Condutores reconhecida pelo nome Conductores']);
    expect(rows[6]).toMatchObject({ pending: true, text: 'Não é possível confirmar · valores do último salvamento' });
  });

  it('destaca erros de fórmula, identificação e extensão divergentes', () => {
    const rows = reviewRows(summary({
      formulaErrors: { total: 4, bySheet: { 'Ratios coste': 2, R2: 2 }, byType: { '#REF!': 4 } },
      identification: { status: 'mismatch', details: ['Info&Cond traz o leilão "LEILÃO 002-2026" e a pasta 004-2026 · mantida a identificação da pasta'] },
      length: { mismatches: [{ sheet: 'R2', cell: 'D48', detail: 'R2 traz 336,6 km e Datos 330,0 km · usada a de R2' }] },
      warnings: ['HT: Pessoal indireto sem quantidades em HT, mas a aba Indirectos tem cargos com quantidade'],
      positionMismatches: [{ sheet: 'K', expected: 'C57', found: 'C58', detail: '' }],
    }), file, 'Vigente', null);
    const byLabel = Object.fromEntries(rows.map((x) => [x.label, x]));
    expect(byLabel['Erros de fórmula']).toMatchObject({ tag: { text: '4 células' }, notes: ['#REF! em Ratios coste e R2 · gravadas como indisponíveis, não como zero'] });
    expect(byLabel['Identificação'].tag?.text).toBe('Divergente');
    expect(byLabel['Extensão'].notes[0]).toMatch(/usada a de R2/);
    expect(byLabel['Avisos']).toMatchObject({ tag: { text: '1' } });
    expect(byLabel['Posição dos rótulos'].notes[0]).toBe('Em K · valores lidos pela posição do rótulo');
  });

  it('informa a situação da extração e da carga inicial', () => {
    const base: ExtractionReview = { scope: '', selection: null, extraction: null, task: null, findings: [], initialLoad: [], history: [] };
    expect(extractionState(base).text).toMatch(/Indique a planilha vigente/);
    const withSelection = { ...base, selection: { scope: '', role: 'current' as const, reidi: null, fileId: '7', name: 'x', revision: null } };
    expect(extractionState({ ...withSelection, task: { id: '1', status: 'running', attempts: 1, error: null } })).toMatchObject({ inProgress: true });
    expect(extractionState(withSelection).text).toBe('Planilha ainda não extraída');
    expect(initialLoadNote({ ...withSelection, initialLoad: [{ id: '1', status: 'completed', fileName: 'Lote 4.xlsm', baseCalcError: true, supersededAt: null }] }))
      .toMatch(/valem os dados da carga inicial.*erro de cálculo/);
    expect(initialLoadNote({ ...withSelection, initialLoad: [{ id: '1', status: 'superseded', fileName: 'x', baseCalcError: false, supersededAt: '2026-11-28' }] }))
      .toMatch(/substituídos/);
    expect(splitSourceRef("'R2'!D48")).toEqual({ sheet: "'R2'", cell: 'D48' });
  });
});
