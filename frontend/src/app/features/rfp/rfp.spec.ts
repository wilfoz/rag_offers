import { describe, expect, it } from 'vitest';
import type { RfpRequirement } from '../../core/api/api.types';
import { factSource, filterRequirements, itemSource, selectionSummary, sourceShort, unbounded, wordDiff } from './rfp';

const req: RfpRequirement = {
  id: '1', position: 1, documentId: '3', fileId: '3', memberPath: '', documentName: 'Minuta de Contrato EPC R1.pdf', chunkId: '9', locator: 'página 1',
  quote: 'O prazo de execução das obras deverá ser de 18 (dezoito) meses.', filePath: '1 - Documentos do Cliente/02 - 16.11.2026/Minuta de Contrato EPC R1.pdf',
  revision: 'R1', deliveryDate: '2026-11-16', category: 'contractual', text: 'Prazo de execução de 18 meses', compliance: 'complies', complianceOrigin: 'suggested',
  suggestedCompliance: 'complies', justification: 'Cronograma de 13 meses', workbookFacts: [], confirmedAt: null, note: null,
};

describe('análise do RFP', () => {
  it('fonte curta e origem com o trecho original', () => {
    expect(sourceShort(req)).toBe('Minuta de Contrato EPC R1 · página 1');
    expect(itemSource(req, 'Exigência')).toMatchObject({
      kind: 'document', value: 'Prazo de execução de 18 meses', location: 'página 1', delivery: 'remessa 16/11/2026 · revisão R1', excerpt: req.quote,
      file: { id: '3', path: req.filePath },
    });
  });

  it('origem de um fato da planilha: aba e célula', () => {
    expect(factSource({ id: 'F2', label: 'Ensaio de arrancamento', value: '20 % das torres', sheet: 'S1', cell: 'E88' }, { fileId: '7', fileName: 'Calculo LT R0.xlsx', path: '2 - Estudo de Custo/Calculo LT R0.xlsx', revision: 'R0' }))
      .toMatchObject({ kind: 'workbook', sheet: 'S1', cell: 'E88', revision: 'R0', file: { id: '7', path: '2 - Estudo de Custo/Calculo LT R0.xlsx' } });
  });

  it('filtros por categoria e atendimento', () => {
    const list = [req, { ...req, id: '2', category: 'technical' as const, compliance: 'deviation' as const }];
    expect(filterRequirements(list, { category: 'technical', compliance: '' }).map((r) => r.id)).toEqual(['2']);
    expect(filterRequirements(list, { category: '', compliance: 'complies' }).map((r) => r.id)).toEqual(['1']);
  });

  it('diferença por palavras', () => {
    expect(wordDiff('prazo é de 20 (vinte) meses', 'prazo é de 18 (dezoito) meses')).toEqual([
      { text: 'prazo é de', kind: 'same' }, { text: '20 (vinte)', kind: 'del' }, { text: '18 (dezoito)', kind: 'ins' }, { text: 'meses', kind: 'same' },
    ]);
    expect(wordDiff('', 'Nova exigência')).toEqual([{ text: 'Nova exigência', kind: 'ins' }]);
  });

  it('resumo da seleção', () => {
    expect(selectionSummary([{ id: 'a', chunkCount: 10 }, { id: 'b', chunkCount: 5 }], new Set(['b']))).toEqual({ documents: 1, chunks: 5 });
  });
});

describe('riscos', () => {
  it('sem limite só quando o documento diz; limite não informado não conta', () => {
    expect(unbounded({ responsible: 'contractor', limit: 'Sem limite' })).toBe(true);
    expect(unbounded({ responsible: 'contractor', limit: null })).toBe(false);
    expect(unbounded({ responsible: 'client', limit: 'Sem limite' })).toBe(false);
  });
});
