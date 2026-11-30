import { describe, expect, it } from 'vitest';
import { changedPassages, compareDeliveries, myersDiff, rebuildUnits, sentences, TooManyChangesError, type DeliveryDocument } from '../../../src/modules/rfp-analysis/domain/delivery-comparison.js';
import { isDefaultSelection } from '../../../src/modules/rfp-analysis/domain/document-selection.js';
import { isUnboundedContractorRisk, requirementKey } from '../../../src/modules/rfp-analysis/domain/requirement.js';
import { selectFacts } from '../../../src/modules/rfp-analysis/domain/workbook-facts.js';

const doc = (name: string, folders: string[] = [], subtype: string | null = null, extension = 'pdf') => ({ name, folders, subtype, extension });

describe('seleção padrão dos documentos', () => {
  it('principais tipos do cliente entram', () => {
    expect(isDefaultSelection(doc('RFP_AB - LT Trecho C e D_Final.pdf'))).toBe(true);
    expect(isDefaultSelection(doc('5 - Multas.pdf'))).toBe(true);
    expect(isDefaultSelection(doc('4 - Seguros.pdf'))).toBe(true);
    expect(isDefaultSelection(doc('3 - Anexo III_Matriz de Responsabilidade_Planova_LT_Revisar.xlsx', [], null, 'xlsx'))).toBe(true);
    expect(isDefaultSelection(doc('ANEXO I - Termo de Referencia - EPC_SE - Lote 2.pdf'))).toBe(true);
    expect(isDefaultSelection(doc('Minuta Contrato EPC.docx', [], null, 'docx'))).toBe(true);
    expect(isDefaultSelection(doc('Anexo_2-05_Lote_05.pdf', ['02 - 06.04.2026', '1 - ET']))).toBe(true);
    expect(isDefaultSelection(doc('Anexo I - Especificações Traçados e Definições de Torres Rev00.docx', ['03 - 05.05.2026 Anexos Contrato', 'Anexo I - Especificações Técnicas'], 'route', 'docx'))).toBe(true);
    expect(isDefaultSelection(doc('Capítulo I - Diretrizes de Planejamento e Controle .pdf', ['03 - 05.05.2026 Anexos Contrato', 'Anexo XIII – Diretrizes e Requisitos da Contratante']))).toBe(true);
  });

  it('desenhos, traçados, matrizes de embalagem e políticas ficam fora', () => {
    expect(isDefaultSelection(doc('ABLT-GELT-ET-M-ESDE-0139-00.PDF', ['11 - Situação', '5. ESTRUTURAS', '1. SILHUETA']))).toBe(false);
    expect(isDefaultSelection(doc('ABLT-GELT-BR-M-ESLI-0001-00 - E51CRB - Matriz de embalagem.pdf', ['02 - 06.04.2026', '1 - ET', 'Matriz de Embalagem - Brametal']))).toBe(false);
    expect(isDefaultSelection(doc('Traçado.kmz', [], 'route', 'kmz'))).toBe(false);
    expect(isDefaultSelection(doc('Código de Conduta Ética ENGIE.pdf', ['03 - 05.05.2026 Anexos Contrato', 'Anexo XXI – Políticas ENGIE']))).toBe(false);
    expect(isDefaultSelection(doc('MANUAL COTACAO atual.pdf', ['01 - 25.03.2026']))).toBe(false);
  });
});

describe('exigências e riscos', () => {
  it('chave de exigência ignora caixa, acento e pontuação', () => {
    expect(requirementKey('3', 'Prazo de execução: 18 meses.')).toBe(requirementKey('3', 'prazo de EXECUCAO 18 meses'));
    expect(requirementKey('3', 'x')).not.toBe(requirementKey('4', 'x'));
  });

  it('risco da contratada sem limite', () => {
    expect(isUnboundedContractorRisk({ responsible: 'contractor', limit: 'Sem limite' })).toBe(true);
    expect(isUnboundedContractorRisk({ responsible: 'contractor', limit: null })).toBe(false);
    expect(isUnboundedContractorRisk({ responsible: 'contractor', limit: '10% do valor do contrato' })).toBe(false);
    expect(isUnboundedContractorRisk({ responsible: 'client', limit: null })).toBe(false);
  });
});

describe('fatos da planilha', () => {
  const facts = [
    { id: 'F1', label: 'Prazo total do cronograma (meses)', value: '14', sheet: 'Cronograma', cell: 'H40', general: true },
    { id: 'F2', label: 'Ensaio de arrancamento de fundações estaiadas', value: '20 % das torres', sheet: 'R1', cell: 'C88' },
    { id: 'F3', label: 'Lançamento de cabos condutores', value: '120 km', sheet: 'R1', cell: 'C40' },
  ];
  it('escolhe os fatos com palavras em comum e mantém os gerais', () => {
    const r = selectFacts('Ensaio de arrancamento em 100% das fundações estaiadas', facts);
    expect(r.map((f) => f.id)).toEqual(['F1', 'F2']);
  });
});

describe('comparação entre remessas', () => {
  const d = (id: string, familyKey: string, deliveryDate: string, extra: Partial<DeliveryDocument> = {}): DeliveryDocument => ({
    id, familyKey, name: `${familyKey}.pdf`, deliveryDate, revision: null, hash: `h${id}`, modifiedAt: new Date(deliveryDate), removed: false, ...extra,
  });

  it('novos, alterados e removidos, de forma cumulativa', () => {
    const docs = [
      d('1', 'minuta', '2026-09-14', { revision: 'R0' }),
      d('2', 'tr', '2026-09-14'),
      d('3', 'manual', '2026-09-14', { removed: true }),
      d('4', 'minuta', '2026-11-16', { revision: 'R1' }),
      d('5', 'cronograma', '2026-11-16'),
      d('6', 'tr', '2026-11-16', { hash: 'h2' }),
    ];
    const r = compareDeliveries(docs, '2026-09-14', '2026-11-16');
    expect(r.added.map((x) => x.id)).toEqual(['5']);
    expect(r.changed.map((x) => [x.before.id, x.after.id])).toEqual([['1', '4']]);
    expect(r.removed.map((x) => x.id)).toEqual(['3']);
  });

  it('a remessa de origem precisa ser anterior', () => {
    expect(() => compareDeliveries([], '2026-11-16', '2026-09-14')).toThrow();
  });

  it('remonta o texto sem a sobreposição dos trechos', () => {
    const units = rebuildUnits([
      { position: 0, locator: 'página 1', content: 'Cláusula 5.1. O prazo de execução das obras é de vinte meses.' },
      { position: 1, locator: 'página 1', content: 'execução das obras é de vinte meses. Cláusula 5.2. A mobilização ocorre em 30 dias.' },
      { position: 2, locator: 'página 2', content: 'Cláusula 14.3. Multa de 0,05% por dia de atraso.' },
    ]);
    expect(units).toEqual([
      { locator: 'página 1', text: 'Cláusula 5.1. O prazo de execução das obras é de vinte meses. Cláusula 5.2. A mobilização ocorre em 30 dias.' },
      { locator: 'página 2', text: 'Cláusula 14.3. Multa de 0,05% por dia de atraso.' },
    ]);
  });

  it('trechos alterados com o texto antes e depois', () => {
    const before = sentences([{ locator: 'página 3', text: 'O prazo de execução das obras é de 20 (vinte) meses. A garantia é de 24 meses. A multa é de 0,05% por dia de atraso.' }]);
    const after = sentences([{ locator: 'página 3', text: 'O prazo de execução das obras é de 18 (dezoito) meses. A garantia é de 24 meses. A multa é de 0,1% por dia de atraso. Nova exigência de seguro.' }]);
    const { passages } = changedPassages(before, after);
    expect(passages.map((p) => [p.before, p.after])).toEqual([
      ['O prazo de execução das obras é de 20 (vinte) meses.', 'O prazo de execução das obras é de 18 (dezoito) meses.'],
      ['A multa é de 0,05% por dia de atraso.', 'A multa é de 0,1% por dia de atraso. Nova exigência de seguro.'],
    ]);
    expect(passages[0].locator).toBe('página 3');
  });

  it('o rótulo da cláusula fica junto da frase', () => {
    expect(sentences([{ locator: 'p', text: 'Cláusula 5.1. O prazo é de 18 meses. 14.3. A multa é de 0,1%.' }]).map((s) => s.text))
      .toEqual(['Cláusula 5.1. O prazo é de 18 meses.', '14.3. A multa é de 0,1%.']);
  });

  it('espaços, quebras e hifenização não contam como alteração', () => {
    const before = sentences([{ locator: 'p', text: 'A contratada deve forne-\ncer os isoladores.' }]);
    const after = sentences([{ locator: 'p', text: 'A contratada  deve fornecer os isoladores.' }]);
    expect(changedPassages(before, after).passages).toEqual([]);
  });

  it('diferença mínima (Myers) e limite de alterações', () => {
    const ops = myersDiff(['a', 'b', 'c'], ['a', 'x', 'c']);
    expect(ops.map((o) => o.kind)).toEqual(['equal', 'delete', 'insert', 'equal']);
    expect(() => myersDiff(['a', 'b', 'c'], ['x', 'y', 'z'], 2)).toThrow(TooManyChangesError);
  });
});
