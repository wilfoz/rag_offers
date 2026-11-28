import type { ConferenciaExtracao, ResumoConferencia } from '../api/tipos';
import { linhasConferencia, notaCargaInicial, separarOrigem, situacaoExtracao } from './conferencia';

const resumo = (o: Partial<ResumoConferencia> = {}): ResumoConferencia => ({
  linhas: [
    { numero: 1, tensao_kv: 525, nome: 'Rio Brilhante – Sarandi', extensao_km: 307.492, fonte_extensao: 'R1', origem: 'R1!D48' },
    { numero: 2, tensao_kv: 525, nome: 'Chapadão – Rio Brilhante', extensao_km: 336.621, fonte_extensao: 'R2', origem: 'R2!D48' },
    { numero: 3, tensao_kv: 525, nome: 'Trecho 3', extensao_km: 219, fonte_extensao: 'R3', origem: 'R3!D48' },
  ],
  extensao_total_km: 863.113, tensoes_kv: [525], origem_linhas: 'Datos!B6:B8',
  abas: { previstas: 37, lidas: 37, ausentes: [], por_apelido: [{ oficial: 'Condutores', real: 'Conductores' }], series: [1, 2, 3] },
  erros_formula: { total: 0, por_aba: {}, tipos: {} },
  identificacao: { situacao: 'confere', detalhes: [] },
  extensao: { divergencias: [] }, posicoes_divergentes: [], rotulos_ausentes: 0, avisos: [], riscos: 114,
  recalculo: { modo: 'auto', confirmavel: false, mensagem: 'Não é possível confirmar · valores do último salvamento' },
  ...o,
});
const arq = { id: '7', caminho: '2 - Estudo de Custo/Lote 4.xlsm' };

describe('conferência da extração', () => {
  it('monta as linhas como no protótipo, com a origem das linhas na aba Datos', () => {
    const l = linhasConferencia(resumo(), arq, 'Vigente, com REIDI', '2026-10-30T18:00:00Z');
    expect(l.map((x) => x.rotulo)).toEqual(['Linhas encontradas', 'Abas lidas', 'Erros de fórmula', 'Identificação', 'Extensão', 'Riscos', 'Planilha recalculada']);
    expect(l[5].texto).toBe('114 riscos em Risk1 a Risk3');
    expect(l[0].texto).toBe('3 linhas · 525 kV · 863,1 km');
    expect(l[0].origem).toMatchObject({ tipo: 'planilha', aba: 'Datos', celula: 'B6:B8', arquivo: arq, revisao: 'Vigente, com REIDI' });
    expect(l[1].texto).toBe('37 de 37 previstas · séries 1 a 3');
    expect(l[1].notas).toEqual(['Condutores reconhecida pelo nome Conductores']);
    expect(l[6]).toMatchObject({ pendente: true, texto: 'Não é possível confirmar · valores do último salvamento' });
  });

  it('destaca erros de fórmula, identificação e extensão divergentes', () => {
    const l = linhasConferencia(resumo({
      erros_formula: { total: 4, por_aba: { 'Ratios coste': 2, R2: 2 }, tipos: { '#REF!': 4 } },
      identificacao: { situacao: 'divergente', detalhes: ['Info&Cond traz o leilão "LEILÃO 002-2026" e a pasta 004-2026 · mantida a identificação da pasta'] },
      extensao: { divergencias: [{ aba: 'R2', celula: 'D48', detalhe: 'R2 traz 336,6 km e Datos 330,0 km · usada a de R2' }] },
      avisos: ['HT: Pessoal indireto sem quantidades em HT, mas a aba Indirectos tem cargos com quantidade'],
      posicoes_divergentes: [{ aba: 'K', esperado: 'C57', encontrado: 'C58', detalhe: '' }],
    }), arq, 'Vigente', null);
    const por = Object.fromEntries(l.map((x) => [x.rotulo, x]));
    expect(por['Erros de fórmula']).toMatchObject({ tag: { texto: '4 células' }, notas: ['#REF! em Ratios coste e R2 · gravadas como indisponíveis, não como zero'] });
    expect(por['Identificação'].tag?.texto).toBe('Divergente');
    expect(por['Extensão'].notas[0]).toMatch(/usada a de R2/);
    expect(por['Avisos']).toMatchObject({ tag: { texto: '1' } });
    expect(por['Posição dos rótulos'].notas[0]).toBe('Em K · valores lidos pela posição do rótulo');
  });

  it('informa a situação da extração e da carga inicial', () => {
    const base: ConferenciaExtracao = { escopo: '', vigente: null, extracao: null, tarefa: null, ocorrencias: [], carga_inicial: [], historico: [] };
    expect(situacaoExtracao(base).texto).toMatch(/Indique a planilha vigente/);
    const v = { ...base, vigente: { escopo: '', papel: 'vigente' as const, reidi: null, arquivoId: '7', nome: 'x', revisao: null } };
    expect(situacaoExtracao({ ...v, tarefa: { id: '1', situacao: 'em_execucao', tentativas: 1, erro: null } })).toMatchObject({ emAndamento: true });
    expect(situacaoExtracao(v).texto).toBe('Planilha ainda não extraída');
    expect(notaCargaInicial({ ...v, carga_inicial: [{ id: '1', situacao: 'concluida', arquivo_nome: 'Lote 4.xlsm', base_erro_calculo: true, substituida_em: null }] }))
      .toMatch(/valem os dados da carga inicial.*erro de cálculo/);
    expect(notaCargaInicial({ ...v, carga_inicial: [{ id: '1', situacao: 'substituida', arquivo_nome: 'x', base_erro_calculo: false, substituida_em: '2026-11-28' }] }))
      .toMatch(/substituídos/);
    expect(separarOrigem("'R2'!D48")).toEqual({ aba: "'R2'", celula: 'D48' });
  });
});
