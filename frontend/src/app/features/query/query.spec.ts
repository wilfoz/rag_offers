import { describe, expect, it } from 'vitest';
import type { Citation } from '../../core/api/api.types';
import { answerParts, citationLabel, citationSource, periodRange, toFilters } from './query';

const citation: Citation = {
  number: 1, quote: 'O prazo de execução das obras é de 18 (dezoito) meses', chunkId: '9', documentId: '3', documentName: 'Termo de Referência.pdf',
  memberPath: '', fileId: '3', filePath: '1- Documentos do Cliente/01 - 25.03.2026/Termo de Referência.pdf', locator: 'página 2', page: 2,
  section: null, revision: null, deliveryDate: '2026-03-25', kind: 'client', opportunityId: '1', opportunityFolder: '2026-050 - LT - ENGIE - Asa Branca',
  client: 'ENGIE', language: 'pt', isCurrent: true,
};

describe('consulta', () => {
  it('filtros: vazio é "todos" e por padrão só revisões vigentes', () => {
    const f = toFilters({ opportunityId: '1', client: '', kind: 'client', voltageKv: '500', period: 'any', currentOnly: true });
    expect(f).toEqual({ opportunityIds: ['1'], clients: [], kinds: ['client'], voltagesKv: [500], from: null, to: null, currentOnly: true });
  });

  it('período relativo à data de hoje', () => {
    expect(periodRange('year', new Date('2026-11-28T12:00:00Z'))).toEqual({ from: '2026-01-01', to: '2026-11-28' });
    expect(periodRange('6m', new Date('2026-11-28T12:00:00Z'))).toEqual({ from: '2026-05-28', to: '2026-11-28' });
  });

  it('citação: rótulo com arquivo, local e revisão, e origem para o painel com o trecho', () => {
    expect(citationLabel(citation)).toBe('Termo de Referência.pdf · página 2 · sem revisão');
    expect(citationSource(citation)).toMatchObject({
      kind: 'document', value: 'Termo de Referência.pdf', location: 'página 2', delivery: 'remessa 25/03/2026',
      excerpt: citation.quote, file: { id: '3', path: citation.filePath },
    });
    expect(citationLabel({ ...citation, memberPath: 'Minuta/Anexo I.pdf', documentName: 'Anexo I.pdf', isCurrent: false, revision: 'R0' }))
      .toBe('Anexo I.pdf (em Termo de Referência.pdf) · página 2 · revisão R0 · revisão anterior');
  });

  it('chamadas [n] da resposta separadas do texto', () => {
    expect(answerParts('O prazo é de 18 meses [1] e a garantia de 24 [2].')).toEqual([
      { text: 'O prazo é de 18 meses ', ref: null }, { text: '[1]', ref: 1 }, { text: ' e a garantia de 24 ', ref: null }, { text: '[2]', ref: 2 }, { text: '.', ref: null },
    ]);
  });
});
