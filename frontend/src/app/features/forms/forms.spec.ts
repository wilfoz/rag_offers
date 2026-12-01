import { describe, expect, it } from 'vitest';
import type { FormRisk, FormsView, GeneratedForm } from '../../core/api/api.types';
import { fieldSummary, generatedOf, keptRisks, originLabel } from './forms';

describe('fichas', () => {
  it('resumo dos campos, riscos mantidos e origem', () => {
    const f = { form: 'A', title: 'A', template: 'x', blocked: null, hasRisks: false, manual: ['Tipo de oferta', 'Moneda'],
      fields: [{ key: 'client', title: 'Cliente', value: 'ENGIE', reason: null, source: null }, { key: 'advance', title: 'Anticipo', value: null, reason: 'sem fonte', source: null }] } as FormsView['forms'][number];
    expect(fieldSummary(f)).toBe('4 campos · 1 com fonte · 2 manuais');
    const risks = [{ id: '1', discarded: false }, { id: '2', discarded: true }] as FormRisk[];
    expect(keptRisks(risks).map((r) => r.id)).toEqual(['1']);
    expect(originLabel({ id: 'K1', origin: 'workbook', text: '', ref: 'Risk1!C12', source: null as never })).toBe('Planilha · Risk1!C12');
    expect(originLabel({ id: 'R1', origin: 'rfp', text: '', ref: 'RFP.pdf, página 3', source: null as never })).toBe('RFP.pdf, página 3');
    const g = [{ id: '1', form: 'A', createdAt: '2026-12-01T10:00:00Z' }, { id: '2', form: 'C', createdAt: '2026-12-01T11:00:00Z' }, { id: '3', form: 'A', createdAt: '2026-12-01T12:00:00Z' }] as GeneratedForm[];
    expect(generatedOf(g, 'A').map((x) => x.id)).toEqual(['3', '1']);
  });
});
