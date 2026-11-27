import { describe, expect, it } from 'vitest';
import { escopoCusto, ignorarArquivo, lerCaminho, semNumeracao, situacaoInicial } from '../src/inventario/caminho.js';

describe('lerCaminho', () => {
  it('arquivo em Proposta Entregue (cenário da especificação)', () => {
    expect(lerCaminho('5 - Proposta Entregue/5.4 - 03.06.2026 R1/Proposta Técnica/PT.pdf')).toMatchObject({
      secao: 'Proposta Entregue', remessaData: '2026-06-03', revisao: 'R1', extensao: 'pdf', nome: 'PT.pdf',
    });
  });

  it('remessa do cliente com data e sem revisão', () => {
    expect(lerCaminho('1- Documentos do Cliente/01 - 25.03.2026/ET/espec.pdf')).toMatchObject({
      secao: 'Documentos do Cliente', remessaData: '2026-03-25', revisao: null,
    });
  });

  it('data com hífens e revisão na mesma pasta', () => {
    expect(lerCaminho('5 - Proposta Entregue/5.4 - 30-04-2026 R3/x.zip')).toMatchObject({ remessaData: '2026-04-30', revisao: 'R3' });
  });

  it('revisão da planilha de custo pelo nome do arquivo', () => {
    expect(lerCaminho('2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm')).toMatchObject({
      secao: 'Estudo de Custo', remessaData: null, revisao: 'R2', extensao: 'xlsm',
    });
  });

  it('não confunde datas de dois dígitos nem datas inválidas', () => {
    expect(lerCaminho('2 - Estudo de Custo/Obsoleto-02-10-26/a.xlsx').remessaData).toBeNull();
    expect(lerCaminho('1 - Docs/31.04.2026/a.pdf').remessaData).toBeNull();
  });

  it('arquivo na raiz da oportunidade não tem seção', () => {
    expect(lerCaminho('leia-me.txt')).toMatchObject({ secao: null, extensao: 'txt' });
  });

  it('semNumeracao', () => {
    expect(semNumeracao('10 -  MOU e Solicitação de Clientes')).toBe('MOU e Solicitação de Clientes');
    expect(semNumeracao('2.1 - Planilha Custo')).toBe('Planilha Custo');
    expect(semNumeracao('Lote 04')).toBe('Lote 04');
  });
});

describe('situação inicial e arquivos ignorados', () => {
  it('DWG fica fora da análise; atalhos do Google Drive ficam como apenas na nuvem', () => {
    expect(situacaoInicial('dwg')).toBe('fora_da_analise');
    expect(situacaoInicial('gsheet')).toBe('apenas_nuvem');
    expect(situacaoInicial('pdf')).toBe('a_analisar');
  });

  it('ignora arquivos de sistema e travas do Office', () => {
    expect(ignorarArquivo('desktop.ini')).toBe(true);
    expect(ignorarArquivo('~$Calculo LT.xlsm')).toBe(true);
    expect(ignorarArquivo('Calculo LT.xlsm')).toBe(false);
  });
});

describe('escopoCusto', () => {
  it('estudo de leilão: a subpasta do lote é o escopo', () => {
    expect(escopoCusto('4 - Estudo de Custo/Lote 04/2 - Estudo de Custo/x.xlsm', 'estudo_leilao')).toBe('Lote 04');
    expect(escopoCusto('4 - Estudo de Custo/Lote 02 (AXIA)/a/b.xlsm', 'estudo_leilao')).toBe('Lote 02 (AXIA)');
  });

  it('proposta comum: escopo único', () => {
    expect(escopoCusto('2 - Estudo de Custo/2.1 - Planilha Custo/x.xlsm', 'proposta')).toBe('');
  });

  it('fora da seção de estudo de custo não tem escopo', () => {
    expect(escopoCusto('3 - Cotações/x.xlsx', 'proposta')).toBeNull();
  });
});
