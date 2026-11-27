import { describe, expect, it } from 'vitest';
import { classificarIgnorados, scanRoot, type DirNode, type Entry } from '../src/lib/scan';

type Tree = { [name: string]: Tree | number };
function mock(name: string, t: Tree): DirNode {
  return { name, async list() {
    return Object.entries(t).map(([n, v]): Entry => (typeof v === 'number'
      ? { kind: 'file', name: n, getFile: async () => ({ size: v, lastModified: Date.UTC(2026, 3, 1), name: n }) as unknown as File }
      : { kind: 'dir', name: n, node: mock(n, v) }));
  } };
}
const BIG = 30e6;

describe('scanRoot', () => {
  it('encontra ofertas, séries, revisões e pastas de entrega', async () => {
    const root = mock('BRA-2026', {
      '2026-062 - ISA - Jales': {
        '4 - Estudo de Custo': { '2.1 - Planilha Custo': { 'Calculo LT 2026-062 Jales R0.xlsm': BIG, 'Calculo LT 2026-062 Jales R1.xlsm': BIG, 'pequena.xlsx': 1000 } },
        '5 - Proposta Entregue': { '5.1 - 10.03.2026 R0': {}, '5.2 - 22.04.2026 R1': {} },
      },
      '2026-099 - X - Sem planilha': { '4 - Estudo de Custo': {} },
      'Referência': { '4 - Estudo de Custo': { 'x R0.xlsm': BIG } },
    });
    const us = await scanRoot(root);
    const jales = us.find((u) => u.unit.cod === '2026-062')!;
    expect(jales.series).toHaveLength(1);
    expect(jales.series[0].files.map((f) => f.rev)).toEqual([1, 0]);
    expect(jales.entregaNames).toHaveLength(2);
    expect(us.find((u) => u.unit.cod === '2026-099')?.series).toHaveLength(0);
    expect(us.some((u) => /refer/i.test(u.unit.folder))).toBe(false);
  });
});

describe('scanRoot com itens inacessíveis (Drive para Desktop)', () => {
  it('ignora pasta/arquivo com NotFoundError e continua', async () => {
    const nf = () => Object.assign(new Error('A requested file or directory could not be found'), { name: 'NotFoundError' });
    const bad: DirNode = { name: 'Atalho quebrado', list: async () => { throw nf(); } };
    const root: DirNode = { name: 'BRA-2026', list: async () => [
      { kind: 'dir', name: 'Atalho quebrado', node: bad },
      { kind: 'dir', name: '2026-062 - ISA - Jales', node: { name: '2026-062 - ISA - Jales', list: async () => [
        { kind: 'dir', name: '4 - Estudo de Custo', node: { name: '4 - Estudo de Custo', list: async () => [
          { kind: 'file', name: 'Calculo LT 2026-062 R0.xlsm', getFile: async () => ({ size: 30e6, lastModified: 0 }) as unknown as File },
          { kind: 'file', name: 'Calculo LT 2026-062 R1.xlsm', getFile: async () => { throw nf(); } },
        ] } },
      ] } },
    ] };
    const issues: { path: string; erro: string }[] = [];
    const us = await scanRoot(root, () => {}, (i) => issues.push(i));
    expect(us.find((u) => u.unit.cod === '2026-062')?.series[0].files).toHaveLength(1);
    expect(issues).toHaveLength(2);
    expect(issues[0].erro).toMatch(/inacessível/);
    // a planilha ilegível dentro de "Estudo de Custo" é crítica; o atalho quebrado na raiz não
    const { criticos, outros } = classificarIgnorados(issues);
    expect(criticos).toHaveLength(1);
    expect(criticos[0]).toMatchObject({ cod: '2026-062', path: expect.stringContaining('R1.xlsm') });
    expect(outros.map((o) => o.path)).toEqual(['BRA-2026 / Atalho quebrado']);
  });
});

describe('classificarIgnorados', () => {
  it('pasta ilegível dentro de Estudo de Custo de leilão é crítica, com o código do leilão e o tamanho do caminho', () => {
    const path = ['BRA-2026', '004-2026', 'LOTE 3 (TAESA)', '4 - Estudo de Custo', '2.1 - Planilha'].join(' / ');
    const { criticos, outros } = classificarIgnorados([{ path, erro: 'x' }, { path: 'BRA-2026 / 2026-010 - X / 1 - Documentos do cliente', erro: 'y' }]);
    expect(criticos).toEqual([{ path, erro: 'x', cod: '004-2026', tamanho: path.split(' / ').join('\\').length }]);
    expect(outros).toHaveLength(1);
  });
});
