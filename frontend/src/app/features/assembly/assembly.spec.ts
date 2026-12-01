import { describe, expect, it } from 'vitest';
import type { OpportunityFile, PriceSuggestion, ProposalDraft } from '../../core/api/api.types';
import { complementaryCandidates, draftFile, draftPendings, factSource, fieldCount, fieldLabel, latestDraft } from './assembly';

const draft = (revision: number, over: Partial<ProposalDraft> = {}): ProposalDraft => ({
  id: String(revision + 1), opportunityId: '2', scope: '', revision, status: 'draft', folder: `x/R${revision}`,
  files: [{ kind: 'PT', name: `A-PT-R${revision}.docx` }, { kind: 'PC', name: `A-PC-R${revision}.docx` }],
  fields: [
    { key: 'client', label: 'Cliente', line: null, status: 'filled', value: 'ENGIE', reason: null, source: null },
    { key: 'opgw', label: 'Cabo para-raios de fibra', line: 2, status: 'pending', value: null, reason: 'nenhum cabo com extensão na aba CG', source: null },
    { key: 'price_without_reidi', label: 'Valor sem REIDI · L1', line: 1, status: 'pending', value: null, reason: null, source: null },
  ],
  leftovers: ['Planilha de preços do cliente: AB_LT!21 (2.2 · Mobilização · vb): G21 sem valor'],
  complementary: [], changes: null, extractionId: '4', createdAt: '2026-12-01T10:00:00Z', approvedAt: null, ...over,
});

const file = (id: string, path: string, over: Partial<OpportunityFile> = {}) => ({
  id, path, name: path.split('/').pop()!, extension: 'pdf', size: 1, modifiedAt: '2026-01-01', section: 'Documentos do Cliente', deliveryDate: null, revision: null,
  state: 'unchanged', analysisStatus: 'analyzed', analyzedAt: null, ...over,
}) as OpportunityFile;

describe('montagem da proposta', () => {
  it('última revisão, contagem de campos e arquivos das minutas', () => {
    const d = latestDraft([draft(0), draft(2), draft(1)])!;
    expect(d.revision).toBe(2);
    expect(fieldCount(d)).toEqual({ filled: 1, total: 3 });
    expect(draftFile(d, 'PC')?.name).toBe('A-PC-R2.docx');
    expect(latestDraft([])).toBeNull();
    expect(draftFile(null, 'PT')).toBeNull();
  });

  it('pendências: campos pendentes com a linha e o que sobrou no documento', () => {
    expect(draftPendings(draft(0))).toEqual([
      { label: 'Cabo para-raios de fibra · L2', reason: 'nenhum cabo com extensão na aba CG' },
      { label: 'Valor sem REIDI · L1', reason: 'sem fonte na base' },
      { label: 'Planilha de preços do cliente', reason: 'AB_LT!21 (2.2 · Mobilização · vb): G21 sem valor' },
    ]);
    expect(fieldLabel({ key: 'client', label: 'Cliente', line: null })).toBe('Cliente');
  });

  it('origem do fato de uma sugestão: planilha de custo, aba e célula', () => {
    const s = { fact: { id: 'C:R1!S29', label: '[com REIDI] L1 · R1 · INGENIERIA · venda (R$)', value: 922033.38, sheet: 'R1', cell: 'S29', file: 'Calculo LT.xlsx', fileId: '70', revision: 'R3' } } as PriceSuggestion;
    expect(factSource(s)).toMatchObject({ kind: 'workbook', sheet: 'R1', cell: 'S29', file: { id: '70', path: 'Calculo LT.xlsx' }, revision: 'R3' });
  });

  it('arquivos complementares: analisados, do escopo, mais recentes primeiro', () => {
    const files = [
      file('1', 'Lote 02/1 - Doc/a.pdf', { deliveryDate: '2026-08-25' }),
      file('2', 'Lote 02/1 - Doc/b.pdf', { deliveryDate: '2026-10-14' }),
      file('3', 'Lote 04/1 - Doc/c.pdf'),
      file('4', 'Lote 02/1 - Doc/d.pdf', { analysisStatus: 'pending' }),
      file('5', 'Lote 02/1 - Doc/e.pdf', { state: 'removed' }),
    ];
    expect(complementaryCandidates(files, 'Lote 02').map((x) => x.id)).toEqual(['2', '1']);
    expect(complementaryCandidates(files, '').map((x) => x.id)).toEqual(['2', '1', '3']);
  });
});
