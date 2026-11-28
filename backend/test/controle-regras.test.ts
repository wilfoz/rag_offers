// Leitura da aba PROGRAMACIÓN e regras do Controle de Ofertas, sem banco (add-offer-control-import).
import { describe, expect, it } from 'vitest';
import { abrirPastaDeTrabalho } from '@rag-ofertas/planilhas';
import { decomporCodigo, lerControleDeAba, lerData, textoCelula } from '../src/controle/leitura.js';
import { candidatosDoLote, classificarResultado, ligar, lerLote, revisaoVigente, type RegistroRegra } from '../src/controle/regras.js';
import { montarPlanilha } from '../../packages/planilhas/tests/planilha-sintetica.js';

const CAB = { A8: 'ANO', B8: 'CODIGO', C8: 'AREA LIDER', D8: 'CLIENTE', E8: 'PROYECTO', F8: 'FECHA DE ENTREGA', G8: 'ANO DE APRESENTAÇÃO', H8: 'VALOR ESTIMADO', I8: 'OBSERVACIÓN', J8: 'STATUS', K8: 'FILTRO' };

describe('leitura do controle', () => {
  it('decompõe códigos compostos, datas e textos com quebra de linha', () => {
    expect(decomporCodigo(50)).toEqual({ texto: '50', numero: 50, sufixo: null });
    expect(decomporCodigo('70-2')).toEqual({ texto: '70-2', numero: 70, sufixo: '2' });
    expect(decomporCodigo('26A')).toEqual({ texto: '26A', numero: 26, sufixo: 'A' });
    expect(decomporCodigo('3-SE')).toEqual({ texto: '3-SE', numero: 3, sufixo: 'SE' });
    expect(decomporCodigo('XXX')).toEqual({ texto: 'XXX', numero: null, sufixo: null });
    expect(lerData(46149)).toEqual({ data: '2026-05-07', texto: null });
    expect(lerData('SIN FECHA')).toEqual({ data: null, texto: 'SIN FECHA' });
    expect(lerData('05/09/2023 - PT\r\n25/09/2023 - PC')).toEqual({ data: '2023-09-05', texto: '05/09/2023 - PT\n25/09/2023 - PC' });
    expect(textoCelula('  BESS Sol do Sertão\r\n1.\tSDS BESS – 60 MW  ')).toBe('BESS Sol do Sertão\n1. SDS BESS – 60 MW');
  });

  it('acha as colunas pelo cabeçalho, ignora o cabeçalho repetido e distingue revisões na mesma data', () => {
    const wb = abrirPastaDeTrabalho(montarPlanilha({
      'PROGRAMACIÓN': {
        C3: 'CONTROLE DE OFERTAS', ...CAB,
        A9: 2026, B9: 72, C9: 'SE/LT', D9: 'POTASSIO', E9: 'LT 500 kV\r\nPotássio', F9: 'SIN FECHA', J9: 'ELABORACIÓN',
        A13: 'ANO', B13: 'CODIGO', J13: 'STATUS',
        A14: 2026, B14: 50, D14: 'ENGIE', E14: 'Asa Branca', F14: 46149, J14: 'PRESENTADA REVISION ANTIGUA', K14: 0,
        A15: 2026, B15: 50, D15: 'ENGIE', E15: 'Asa Branca', F15: 46149, H15: 510000000, J15: 'Presentada contratada', K15: 1,
      },
    }));
    const a = wb.ler({ 'PROGRAMACIÓN': { linhas: 100, colunas: 12 } })['PROGRAMACIÓN'];
    const l = lerControleDeAba(a, 'CONTROLE.xlsx');
    expect(l.linhaCabecalho).toBe(8);
    expect(l.cabecalhosRepetidos).toEqual([13]);
    expect(l.colunas).toMatchObject({ ano: 'A', codigo: 'B', situacao: 'J', filtro: 'K' });
    expect(l.registros.map((r) => r.chave)).toEqual(['2026|72|SIN FECHA|1', '2026|50|2026-05-07|1', '2026|50|2026-05-07|2']);
    expect(l.registros[0]).toMatchObject({ projeto: 'LT 500 kV\nPotássio', data_entrega: null, data_entrega_texto: 'SIN FECHA', origem: 'CONTROLE.xlsx · PROGRAMACIÓN!A9' });
    expect(l.registros[2]).toMatchObject({ situacao: 'PRESENTADA CONTRATADA', valor_estimado: 510000000, filtro: 1, linha: 15 });
  });
});

const reg = (id: string, o: Partial<RegistroRegra>): RegistroRegra =>
  ({ id, ano: 2026, codigo_numero: null, cliente: null, projeto: null, data_entrega: null, situacao: null, filtro: 0, linha: Number(id), ...o });

describe('regras', () => {
  it('classifica o resultado em ganha, perdida, encerrada e em andamento', () => {
    expect(classificarResultado('PRESENTADA CONTRATADA')).toBe('ganha');
    expect(classificarResultado('DENEGADA')).toBe('perdida');
    for (const s of ['DESESTIMADA', 'DESCARTADA', 'ANULADA', 'PROYECTO PARALIZADO']) expect(classificarResultado(s)).toBe('encerrada');
    for (const s of ['ELABORACIÓN', 'PRESENTADA ESPERANDO RESOLUCIÓN', 'PRESENTADA REVISION ANTIGUA', null]) expect(classificarResultado(s)).toBe('em_andamento');
  });

  it('liga propostas pelo ano e número base, e lotes de leilão pelo texto do projeto e pelo cliente', () => {
    const regs = [
      reg('1', { codigo_numero: 50 }),
      reg('2', { codigo_numero: 70 }), // "70-2"
      reg('3', { codigo_numero: 102, cliente: 'AXIA', projeto: 'Leillão 004/2026 - Lote 2 Subestações Linhas de Transmissão' }),
      reg('4', { codigo_numero: 91, cliente: 'ARGO', projeto: 'Leilão 004/2026 - LOTE 2 Subestações Linha de Transmissão' }),
      reg('5', { codigo_numero: 110, cliente: 'CELEO', projeto: 'LEILÃO 004/2026 - LOTE 4 Subestação Linha de Transmissão' }),
      reg('6', { codigo_numero: 23, cliente: 'CELEO', projeto: 'LEILÃO 001/2026 - Lote 4 Subestações' }),
      reg('7', { codigo_numero: 12 }),
      reg('8', { codigo_numero: 111, cliente: 'CELEO', projeto: 'LEILÃO 004/2026 - LOTE 7' }),
      reg('9', { codigo_numero: 120, cliente: 'OUTRA', projeto: 'Leilão 004/2026 - Lote 7' }),
      reg('10', { codigo_numero: 113, cliente: 'ENGIE', projeto: 'Leillão 004/2026 - Lote 14 Subestações' }),
    ];
    const ops = [
      { id: 'a', pasta: '2026-050 - LT - ENGIE - Asa Branca', categoria: 'proposta', codigo: '2026-050', escopos: [] },
      { id: 'b', pasta: '2026-070 - LT - X - Y', categoria: 'proposta', codigo: '2026-070', escopos: [] },
      { id: 'c', pasta: '004-2026', categoria: 'estudo_leilao', codigo: '004-2026', escopos: ['Lote 02 (AXIA)', 'Lote 04', 'Lote 07', 'Lote 01', 'fichas oferta'] },
    ];
    const { ligacoes, ambiguos, lotesSemRegistro } = ligar(regs, ops);
    expect(Object.fromEntries([...ligacoes].map(([k, v]) => [k, `${v.oportunidadeId}:${v.escopo}`]))).toEqual({
      1: 'a:', 2: 'b:', 3: 'c:Lote 02 (AXIA)', 5: 'c:Lote 04',
    });
    expect(ambiguos).toEqual([{ oportunidadeId: 'c', escopo: 'Lote 07', codigos: ['2026-111', '2026-120'] }]);
    expect(lotesSemRegistro).toEqual([{ oportunidadeId: 'c', escopo: 'Lote 01' }]);
    expect(lerLote('Lote 02 (AXIA)')).toEqual({ lote: 2, cliente: 'AXIA' });
    // "Lote 14" não é o lote 1.
    expect(candidatosDoLote(regs, '004-2026', 'Lote 01')).toEqual([]);
  });

  it('escolhe a revisão vigente e avisa marcações duplicadas ou ausentes', () => {
    const a = reg('1', { data_entrega: '2026-04-01', filtro: 1, situacao: 'DENEGADA' });
    const b = reg('2', { data_entrega: '2026-05-07', filtro: 1, situacao: 'PRESENTADA CONTRATADA' });
    const c = reg('3', { data_entrega: '2026-03-01', filtro: 0 });
    expect(revisaoVigente([a, c])).toEqual({ vigente: a, aviso: null });
    expect(revisaoVigente([b, a, c])).toMatchObject({ vigente: b, aviso: expect.stringMatching(/2 revisões marcadas/) });
    expect(revisaoVigente([c, { ...a, filtro: 0 }])).toMatchObject({ vigente: { id: '1' }, aviso: expect.stringMatching(/Nenhuma revisão/) });
    expect(revisaoVigente([])).toEqual({ vigente: null, aviso: null });
  });
});
