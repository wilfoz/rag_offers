import { describe, expect, it } from 'vitest';
import { clauseAt, docxUnits } from '../../../src/modules/documents/infrastructure/text-extractors.js';

describe('seções do DOCX por cláusula', () => {
  it('número da cláusula no início da linha', () => {
    expect(clauseAt('CLÁUSULA 3 – PRAZO')).toBe('3');
    expect(clauseAt('3.1 – PRAZO DE EXECUÇÃO')).toBe('3.1');
    expect(clauseAt('15.1.4.1. A compensação à CONTRATADA será…')).toBe('15.1.4.1');
    expect(clauseAt('5. PRAZO')).toBe('5');
    expect(clauseAt('18 meses a partir da ordem de serviço')).toBeNull();
    expect(clauseAt('A CONTRATADA deverá…')).toBeNull();
  });

  it('cada cláusula abre uma seção; subcláusulas fundas e o sumário não', () => {
    const html = [
      '<p>MINUTA DE CONTRATO</p>',
      '<p>CLÁUSULA 3 – PRAZO 12</p>',
      '<p>3.1 – PRAZO DE EXECUÇÃO 12</p>',
      '<p>CLÁUSULA 3 – PRAZO</p>',
      '<p>3.1 – PRAZO DE EXECUÇÃO</p>',
      '<p>3.1.1. O prazo de execução das obras é de 18 (dezoito) meses.</p>',
      '<p>3.2 – MARCOS</p>',
      '<p>A energização ocorre no mês 18.</p>',
      '<h1>Anexo</h1><p>Texto do anexo.</p>',
    ].join('');
    expect(docxUnits(html).map((u) => [u.locator, u.text])).toEqual([
      ['início do documento', 'MINUTA DE CONTRATO\nCLÁUSULA 3 – PRAZO 12\n3.1 – PRAZO DE EXECUÇÃO 12'],
      ['CLÁUSULA 3 – PRAZO', 'CLÁUSULA 3 – PRAZO'],
      ['cláusula 3.1', '3.1 – PRAZO DE EXECUÇÃO\n3.1.1. O prazo de execução das obras é de 18 (dezoito) meses.'],
      ['cláusula 3.2', '3.2 – MARCOS\nA energização ocorre no mês 18.'],
      ['seção "Anexo"', 'Anexo\nTexto do anexo.'],
    ]);
  });
});
