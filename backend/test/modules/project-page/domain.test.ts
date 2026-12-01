import { describe, expect, it } from 'vitest';
import { offerSource } from '../../../src/modules/project-page/application/project-page.queries.js';
import { DOCUMENT_QUESTIONS } from '../../../src/modules/project-page/domain/document-questions.js';
import { fmtDate, fmtNumber, splitRef } from '../../../src/modules/project-page/domain/field-source.js';
import { buildPageFields, type ProjectData } from '../../../src/modules/project-page/domain/page-fields.js';

const base: ProjectData = {
  opportunity: { id: '1', folder: '2026-050 - LT - ENGIE - Asa Branca', code: '2026-050', client: 'ENGIE', project: 'Asa Branca', category: 'proposal' },
  workbook: null, offer: null, firstDelivery: null, run: null, documentFields: [],
};

describe('campos da página', () => {
  it('sem planilha vigente: campos da planilha pendentes com o motivo; identidade pela pasta', () => {
    const { fields, sections } = buildPageFields(base);
    const f = (k: string) => fields.find((x) => x.key === k)!;
    expect(f('voltage')).toMatchObject({ status: 'pending', reason: 'sem planilha de custo vigente extraída' });
    expect(f('structures')).toMatchObject({ status: 'pending', reason: 'sem planilha de custo vigente extraída' });
    expect(f('scope_matrix')).toMatchObject({ status: 'pending', reason: 'sem planilha de custo vigente extraída' });
    expect(f('client')).toMatchObject({ status: 'filled', value: 'ENGIE', source: { kind: 'document', excerpt: base.opportunity.folder } });
    expect(f('proposal_delivery').reason).toBe('oportunidade sem registro no Controle de Ofertas');
    expect(sections.map((s) => s.id)).toEqual(['general', 'engineering', 'scope', 'commercial']);
    expect(sections.every((s) => s.fields >= s.pending)).toBe(true);
  });

  it('Controle de Ofertas: cliente e entrega com a linha da aba PROGRAMACIÓN', () => {
    const { fields } = buildPageFields({ ...base, offer: { client: 'ENGIE', project: 'LT 500kV Medeiros Neto II – João Neiva 2', deliveryDate: '2026-04-17', status: 'PRESENTADA', fileName: 'CONTROLE.xlsx', sheet: 'PROGRAMACIÓN', cell: 'A2081', importedAt: '2026-11-28T20:30:07.645Z' } });
    expect(fields.find((x) => x.key === 'proposal_delivery')).toMatchObject({ value: '17/04/2026', source: { kind: 'workbook', sheet: 'PROGRAMACIÓN', cell: 'A2081', file: { path: 'CONTROLE.xlsx' } } });
    expect(fields.find((x) => x.key === 'project')!.value).toBe('LT 500kV Medeiros Neto II – João Neiva 2');
  });

  it('campo dos documentos: preenchido com trecho; não encontrado com o motivo; falha do preenchimento informada', () => {
    const run = { status: 'completed' as const, createdAt: '2026-11-30T10:00:00Z', finishedAt: '2026-11-30T10:05:00Z', error: null };
    const doc = { documentId: '9', documentName: 'Minuta.docx', fileId: '7', path: '1 - Documentos do Cliente/Minuta.docx', memberPath: '', locator: 'cláusula 5.1', quote: 'prazo de 18 meses', revision: 'R1', deliveryDate: '2026-04-06' };
    const { fields } = buildPageFields({ ...base, run, documentFields: [
      { key: 'execution_term', found: true, value: '18 meses', reason: null, ...doc },
      { key: 'penalties', found: false, value: null, reason: 'não encontrado nos documentos do cliente', ...doc },
    ] });
    expect(fields.find((x) => x.key === 'execution_term')).toMatchObject({
      status: 'filled', source: { kind: 'document', location: 'cláusula 5.1', delivery: 'remessa 06/04/2026 · revisão R1', excerpt: 'prazo de 18 meses', file: { id: '7' } },
    });
    expect(fields.find((x) => x.key === 'penalties')!.reason).toBe('não encontrado nos documentos do cliente');
    const failed = buildPageFields({ ...base, run: { ...run, status: 'failed', error: 'Busca bloqueada' } }).fields;
    expect(failed.find((x) => x.key === 'payment')!.reason).toBe('o preenchimento falhou: Busca bloqueada');
    expect(DOCUMENT_QUESTIONS.filter((q) => q.section === 'commercial')).toHaveLength(8);
  });

  it('formatos e referências', () => {
    expect(fmtNumber(349.6236, 1)).toBe('349,6');
    expect(fmtNumber(12209, 0)).toBe('12.209');
    expect(fmtDate('2026-04-10')).toBe('10/04/2026');
    expect(splitRef('Info&Cond!Q77')).toEqual({ sheet: 'Info&Cond', cell: 'Q77' });
    expect(offerSource('FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx · PROGRAMACIÓN!A2075'))
      .toEqual({ fileName: 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx', sheet: 'PROGRAMACIÓN', cell: 'A2075' });
  });
});
