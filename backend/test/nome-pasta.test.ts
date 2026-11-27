import { describe, expect, it } from 'vitest';
import { lerNomeOportunidade } from '../src/inventario/nome-pasta.js';

describe('lerNomeOportunidade', () => {
  it('nome no padrão (cenário da especificação)', () => {
    expect(lerNomeOportunidade('2026-050 - LT - ENGIE - Asa Branca')).toEqual({
      categoria: 'proposta', codigo: '2026-050', tipo: 'LT', cliente: 'ENGIE', empreendimento: 'Asa Branca',
    });
  });

  it('estudo de leilão (cenário da especificação)', () => {
    expect(lerNomeOportunidade('004-2026')).toEqual({
      categoria: 'estudo_leilao', codigo: '004-2026', tipo: null, cliente: null, empreendimento: null,
    });
  });

  it.each([
    ['2026-026- LT - ISA ENERGIA - São José dos Campos - Taubaté', '2026-026', 'LT', 'ISA ENERGIA', 'São José dos Campos - Taubaté'],
    ['2026-011 - HV- AXIA ENERGIA - Anta', '2026-011', 'HV', 'AXIA ENERGIA', 'Anta'],
    ['2026-007 - BESS - HV - AXIA - Xingo, Igaporã III e Coxilha Negra', '2026-007', 'BESS + HV', 'AXIA', 'Xingo, Igaporã III e Coxilha Negra'],
    ['2026-049 - LT - ISA ENERGIA -  Projeto 23910', '2026-049', 'LT', 'ISA ENERGIA', 'Projeto 23910'],
    ['2026-100- BESS - LIGHTSOURCE - Iracema', '2026-100', 'BESS', 'LIGHTSOURCE', 'Iracema'],
    ['2026-024 - LT - ISA ENERGIA - Ribeirão Preto - Santa Bárbara D´Oeste', '2026-024', 'LT', 'ISA ENERGIA', 'Ribeirão Preto - Santa Bárbara D´Oeste'],
    ['2026-051 - LT - ISA ENERGIA - Projeto 24062 Bertioga II - São Sebastião', '2026-051', 'LT', 'ISA ENERGIA', 'Projeto 24062 Bertioga II - São Sebastião'],
    ['2026-066 - LT - ISA ENERGIA - Projeto 24062 – Bertioga II – São Sebastião (Projeto Executivo)', '2026-066', 'LT', 'ISA ENERGIA', 'Projeto 24062 – Bertioga II – São Sebastião (Projeto Executivo)'],
    ['2026-064 - UTE - HV - MDT - Biribeira', '2026-064', 'UTE + HV', 'MDT', 'Biribeira'],
  ])('nomes reais de BRA-2026: %s', (nome, codigo, tipo, cliente, empreendimento) => {
    expect(lerNomeOportunidade(nome)).toEqual({ categoria: 'proposta', codigo, tipo, cliente, empreendimento });
  });

  it('nome fora do padrão fica com os campos pendentes', () => {
    expect(lerNomeOportunidade('Modelos antigos')).toMatchObject({ categoria: 'fora_do_padrao', codigo: null, cliente: null });
    expect(lerNomeOportunidade('2026-090 - Cliente sem tipo')).toMatchObject({ categoria: 'fora_do_padrao', codigo: '2026-090', cliente: null });
  });
});
