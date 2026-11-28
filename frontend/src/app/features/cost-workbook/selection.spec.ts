import { buildSelection, initialChoice } from './selection';

describe('buildSelection', () => {
  it('exige a versão vigente', () => {
    expect(buildSelection('', { current: null, withReidi: null, withoutReidi: null })).toEqual({ error: 'Escolha a versão vigente.' });
  });

  it('vigente sem classificação de REIDI', () => {
    expect(buildSelection('', { current: '1', withReidi: null, withoutReidi: null })).toEqual({
      selection: { scope: '', current: { fileId: '1', reidi: null }, variant: null },
    });
  });

  it('vigente com REIDI e variante sem REIDI', () => {
    expect(buildSelection('Lote 04', { current: '1', withReidi: '1', withoutReidi: '2' })).toEqual({
      selection: { scope: 'Lote 04', current: { fileId: '1', reidi: 'with_reidi' }, variant: { fileId: '2', reidi: 'without_reidi' } },
    });
  });

  it('vigente sem REIDI e variante com REIDI', () => {
    expect(buildSelection('', { current: '2', withReidi: '1', withoutReidi: '2' })).toMatchObject({
      selection: { current: { fileId: '2', reidi: 'without_reidi' }, variant: { fileId: '1', reidi: 'with_reidi' } },
    });
  });

  it('recusa vigente fora das versões classificadas e a mesma versão nas duas', () => {
    expect(buildSelection('', { current: '3', withReidi: '1', withoutReidi: null })).toHaveProperty('error');
    expect(buildSelection('', { current: '1', withReidi: '1', withoutReidi: '1' })).toHaveProperty('error');
  });

  it('initialChoice reproduz a indicação gravada', () => {
    expect(initialChoice([
      { scope: '', role: 'current', reidi: 'with_reidi', fileId: '1', name: 'a', revision: 'R2' },
      { scope: '', role: 'variant', reidi: 'without_reidi', fileId: '2', name: 'b', revision: 'R2' },
    ])).toEqual({ current: '1', withReidi: '1', withoutReidi: '2' });
  });
});
