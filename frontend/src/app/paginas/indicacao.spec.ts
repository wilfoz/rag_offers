import { escolhaInicial, montarIndicacao } from './indicacao';

describe('montarIndicacao', () => {
  it('exige a versão vigente', () => {
    expect(montarIndicacao('', { vigente: null, comReidi: null, semReidi: null })).toEqual({ erro: 'Escolha a versão vigente.' });
  });

  it('vigente sem classificação de REIDI', () => {
    expect(montarIndicacao('', { vigente: '1', comReidi: null, semReidi: null })).toEqual({
      indicacao: { escopo: '', vigente: { arquivoId: '1', reidi: null }, variante: null },
    });
  });

  it('vigente com REIDI e variante sem REIDI', () => {
    expect(montarIndicacao('Lote 04', { vigente: '1', comReidi: '1', semReidi: '2' })).toEqual({
      indicacao: { escopo: 'Lote 04', vigente: { arquivoId: '1', reidi: 'com_reidi' }, variante: { arquivoId: '2', reidi: 'sem_reidi' } },
    });
  });

  it('vigente sem REIDI e variante com REIDI', () => {
    expect(montarIndicacao('', { vigente: '2', comReidi: '1', semReidi: '2' })).toMatchObject({
      indicacao: { vigente: { arquivoId: '2', reidi: 'sem_reidi' }, variante: { arquivoId: '1', reidi: 'com_reidi' } },
    });
  });

  it('recusa vigente fora das versões classificadas e a mesma versão nas duas', () => {
    expect(montarIndicacao('', { vigente: '3', comReidi: '1', semReidi: null })).toHaveProperty('erro');
    expect(montarIndicacao('', { vigente: '1', comReidi: '1', semReidi: '1' })).toHaveProperty('erro');
  });

  it('escolhaInicial reproduz a indicação gravada', () => {
    expect(escolhaInicial([
      { escopo: '', papel: 'vigente', reidi: 'com_reidi', arquivoId: '1', nome: 'a', revisao: 'R2' },
      { escopo: '', papel: 'variante', reidi: 'sem_reidi', arquivoId: '2', nome: 'b', revisao: 'R2' },
    ])).toEqual({ vigente: '1', comReidi: '1', semReidi: '2' });
  });
});
