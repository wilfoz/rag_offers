import { describe, expect, it } from 'vitest';
import { revOf, serieOf, entregaFrom, unitMeta, mergeBase, withComplementos, withHistogramas, escopoLabel, escopoRegional, buildRecord, grupoDe, maisNova, deduplicar } from '../src/lib/model';
import { fixture as publicada, semFixture } from './fixture';
import type { Base, Oferta, ProducaoLT, SolosLT } from '../src/types';
import type { Extracted } from '../src/lib/extract';

describe('revOf / serieOf', () => {
  it('extrai a revisão sem confundir código e lote', () => {
    expect(revOf('Calculo LT - AXIA-LOTE-001-2026-001_R1 v01.xlsm')).toBe(1);
    expect(revOf('Calculo LT 2026-062 Jales R12.xlsm')).toBe(12);
    expect(revOf('Calculo LT 2026-062 RX.xlsm')).toBe(-1);
    expect(revOf('Calculo LT sem revisao.xlsm')).toBe(-1);
  });
  it('agrupa R0…Rn na mesma série', () => {
    expect(serieOf('Calculo LT 2026-062 Jales R0.xlsm')).toBe(serieOf('Calculo LT 2026-062 Jales R3 v2.xlsm'));
    expect(serieOf('Calculo LT 2026-062 SUL R0.xlsm')).not.toBe(serieOf('Calculo LT 2026-062 SUDESTE R0.xlsm'));
  });
});

describe('entregaFrom', () => {
  it('usa a pasta “Proposta Entregue” quando a revisão da pasta cobre a planilha', () => {
    const e = entregaFrom(['5.1 - 10.03.2026 R0', '5.2 - 22.04.2026 R1'], 1, '2026-05-01');
    expect(e).toEqual({ dt: '2026-04-22', dt0: '2026-03-10', dtsrc: 'pasta 5 - Proposta Entregue' });
  });
  it('cai para a data da planilha quando a pasta é de revisão anterior', () => {
    expect(entregaFrom(['5.1 - 10.03.2026 R0'], 2, '2026-06-15').dt).toBe('2026-06-15');
  });
});

describe('unitMeta / mergeBase', () => {
  it('identifica leilão e oferta privada', () => {
    expect(unitMeta(['BRA-2026', '004-2026', 'Lote 3']).origem).toMatch(/Leilão 004\/2026/);
    expect(unitMeta(['BRA-2026', '2026-062 - ISA - Jales']).cod).toBe('2026-062');
  });
  it('substitui registro e linhas da mesma chave', () => {
    const base = { versao: 1, gerado_em: 'x', ofertas: [{ key: 'a' }, { key: 'b' }], linhas: [{ key: 'a', nome: 'old' }, { key: 'b', nome: 'b' }] } as unknown as Base;
    const out = mergeBase(base, [{ rec: { key: 'a', v: 2 } as never, linhas: [{ key: 'a', nome: 'new' } as never] }]);
    expect(out.ofertas).toHaveLength(2);
    expect(out.linhas.filter((l) => l.key === 'a').map((l) => l.nome)).toEqual(['new']);
  });
  it('substitui o histograma da mesma chave e remove quando a nova revisão não tem', () => {
    const h = (key: string, v: number) => ({ key, ini: '2026-11', mo: { ind: [v], pre: [0], civ: [0], mon: [0], lan: [0], com: [0] }, eq: {} });
    const base = { versao: 1, gerado_em: 'x', ofertas: [{ key: 'a' }, { key: 'b' }], linhas: [], histogramas: [h('a', 1), h('b', 2)] } as unknown as Base;
    const comHist = mergeBase(base, [{ rec: { key: 'a' } as never, linhas: [], hist: h('a', 9) }]);
    expect(comHist.histogramas).toHaveLength(2);
    expect(comHist.histogramas!.find((x) => x.key === 'a')!.mo.ind).toEqual([9]);
    const semHist = mergeBase(base, [{ rec: { key: 'b' } as never, linhas: [], hist: null }]);
    expect(semHist.histogramas!.map((x) => x.key)).toEqual(['a']);
  });
  it.skipIf(semFixture)('withHistogramas preenche só os histogramas da base publicada (paridade de ofertas e linhas)', () => {
    const pub = { ...(structuredClone(publicada) as unknown as Base), histogramas: undefined }; const antes = JSON.stringify({ o: pub.ofertas, l: pub.linhas });
    const hs = pub.ofertas.slice(0, 3).map((o) => ({ key: o.key, ini: '2027-01', mo: { ind: [1], pre: [0], civ: [0], mon: [0], lan: [2], com: [0] }, eq: { GUINDASTE: [1] } }));
    const out = withHistogramas(pub, [...hs, { ...hs[0], key: 'chave-inexistente' }]);
    expect(JSON.stringify({ o: out.ofertas, l: out.linhas })).toBe(antes);
    expect(out.ofertas).toHaveLength(44); expect(out.linhas).toHaveLength(77);
    expect(out.histogramas!.map((h) => h.key)).toEqual(hs.map((h) => h.key)); // chave fora da base é ignorada
  });
  it('base antiga sem histogramas é mesclada normalmente', () => {
    const base = { versao: 1, gerado_em: 'x', ofertas: [], linhas: [] } as unknown as Base;
    const out = mergeBase(base, [{ rec: { key: 'n' } as never, linhas: [], hist: null }]);
    expect(out.ofertas).toHaveLength(1); expect(out.histogramas).toEqual([]);
  });
});

describe('produção e solos na base', () => {
  const pr = (key: string, lt: number): ProducaoLT => ({ key, lt, nome: `LT ${lt}`, kv: 500, km: 10, torres: 20, ton: 100, escala: 'mes', diasUnid: 22, ativ: [] });
  const so = (key: string, lt: number): SolosLT => ({ key, lt, ufs: [{ uf: 'SP', f: 1 }], itens: [] });
  const base = { versao: 1, gerado_em: 'x', ofertas: [{ key: 'a' }, { key: 'b' }], linhas: [],
    producao: [pr('a', 1), pr('a', 2), pr('a', 3), pr('b', 1)], solos: [so('a', 1), so('a', 2), so('a', 3), so('b', 1)] } as unknown as Base;

  it('reimportação de 3 → 2 LTs substitui os registros da chave e mantém os das outras ofertas', () => {
    const out = mergeBase(base, [{ rec: { key: 'a' } as never, linhas: [], hist: null, producao: [pr('a', 1), pr('a', 2)], solos: [so('a', 1), so('a', 2)] }]);
    expect(out.producao!.filter((p) => p.key === 'a').map((p) => p.lt)).toEqual([1, 2]);
    expect(out.solos!.filter((p) => p.key === 'a')).toHaveLength(2);
    expect(out.producao!.filter((p) => p.key === 'b')).toEqual([pr('b', 1)]);
  });
  it('nova revisão sem cronograma remove; item sem os campos (base antiga) mantém', () => {
    const sem = mergeBase(base, [{ rec: { key: 'a' } as never, linhas: [], hist: null, producao: [], solos: [] }]);
    expect(sem.producao!.map((p) => p.key)).toEqual(['b']);
    const antiga = mergeBase(base, [{ rec: { key: 'a' } as never, linhas: [], hist: null }]);
    expect(antiga.producao).toHaveLength(4); expect(antiga.solos).toHaveLength(4);
  });
  it('base antiga sem os campos é mesclada normalmente', () => {
    const b = { versao: 1, gerado_em: 'x', ofertas: [], linhas: [] } as unknown as Base;
    const out = mergeBase(b, [{ rec: { key: 'n' } as never, linhas: [], hist: null, producao: [pr('n', 1)], solos: [] }]);
    expect(out.producao).toEqual([pr('n', 1)]); expect(out.solos).toEqual([]);
  });
  it.skipIf(semFixture)('withComplementos preenche produção e solos sem tocar em ofertas e linhas; oferta não lida mantém os anteriores', () => {
    const pub = structuredClone(publicada) as unknown as Base; const antes = JSON.stringify({ o: pub.ofertas, l: pub.linhas, h: pub.histogramas });
    const [k0, k1] = pub.ofertas.map((o) => o.key);
    const p1 = withComplementos(pub, { producao: new Map([[k0, [pr(k0, 2), pr(k0, 1)]], ['inexistente', [pr('inexistente', 1)]]]), solos: new Map([[k1, [so(k1, 1)]]]) });
    expect(JSON.stringify({ o: p1.ofertas, l: p1.linhas, h: p1.histogramas })).toBe(antes);
    expect(p1.ofertas).toHaveLength(44); expect(p1.linhas).toHaveLength(77);
    expect(p1.producao!.map((p) => [p.key, p.lt])).toEqual([[k0, 1], [k0, 2]]); // ordem da base e nº da LT; chave fora da base ignorada
    // segunda rodada sem ler k0 (planilha inacessível): mantém o que havia
    const p2 = withComplementos(p1, { producao: new Map([[k1, [pr(k1, 1)]]]), solos: new Map() });
    expect(p2.producao!.map((p) => p.key)).toEqual([k0, k0, k1]);
    expect(p2.solos).toEqual([so(k1, 1)]);
  });
});

describe('escopo regional', () => {
  it('reconhece as regiões e mantém os rótulos de escopo', () => {
    expect(escopoRegional('calculo lt axia substituicao de isoladores sudeste 2026 027')).toBe('SUDESTE');
    expect(escopoRegional('calculo lt axia sbustituicao de estruturas sul 2026 028')).toBe('SUL');
    expect(escopoRegional('calculo lt celeo lote 04 2026 xxx')).toBeNull();
    expect(escopoLabel('calculo lt axia substituicao de isoladores sul 2026 027', { clienteHint: 'AXIA' })).toBe('SUL');
    expect(escopoLabel('lote 4 cierre', { clienteHint: null })).toBe('Lote Cierre');
  });
});

describe('mtime_ts no registro', () => {
  const x = { rt: {}, linhas: [] } as unknown as Extracted;
  const unit = unitMeta(['BRA-2026', '004-2026', 'Lote 04']);
  it('grava data e hora da planilha', () => {
    const ms = new Date(2026, 9, 29, 23, 2).getTime();
    const { rec } = buildRecord(x, { unit, serie: 'lote 4 cierre', file: { name: 'Lote 4 (V08d) - CIERRE.xlsm', size: 1, mtime: ms } });
    expect(rec.mtime_ts).toBe(ms);
  });
  it('sem data da planilha fica nulo', () => {
    expect(buildRecord(x, { unit, serie: 's', file: { name: 'a R1.xlsm', size: 1, mtime: null } }).rec.mtime_ts).toBeNull();
  });
});

describe('uma versão por oferta', () => {
  const L04 = '004-2026/Lote 04';
  const of = (key: string, o: Partial<Oferta> = {}): Oferta => ({ key, rev: 0, mtime: '2026-10-01', atualizado: '2026-11-01', ...o }) as Oferta;
  const t = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).getTime();

  it('grupo: mesma pasta junta; regiões separam', () => {
    expect(grupoDe(`${L04}|calculo lt celeo lote 04 2026 xxx`)).toBe(grupoDe(`${L04}|lote 4 cierre`));
    expect(grupoDe(`${L04}|lote 4`)).toBe(grupoDe(`${L04}|lote 4 cierre`));
    const p27 = '2026-027 - LT - AXIA ENERGIA - Substituição de Isoladores';
    expect(grupoDe(`${p27}|calculo lt axia substituicao de isoladores sul 2026 027`)).not.toBe(grupoDe(`${p27}|calculo lt axia substituicao de isoladores sudeste 2026 027`));
    const p07 = '2026-007 - BESS - HV - AXIA - Xingo, Igaporã III e Coxilha Negra';
    expect(grupoDe(`${p07}|calculo lt axia energia lt bess xingo 2026 007`)).toBe(grupoDe(`${p07}|calculo lt axia energia lt nobres e igapora iii 2026 007`));
    expect(grupoDe('004-2026/Lote 07|x')).not.toBe(grupoDe(`${L04}|x`));
  });

  it('vigente: planilha editada por último vence, mesmo com revisão menor', () => {
    const regs = [
      of(`${L04}|a`, { rev: 0, mtime_ts: t(28, 9, 49) }), of(`${L04}|b`, { rev: 0, mtime_ts: t(29, 15, 38) }), of(`${L04}|c`, { rev: 0, mtime_ts: t(27, 20, 6) }),
      of(`${L04}|d`, { rev: 2, mtime_ts: t(23, 9, 4) }), of(`${L04}|e`, { rev: 0, mtime_ts: t(29, 23, 2) }), of('outra|x'),
    ];
    const base = { versao: 1, gerado_em: '', ofertas: regs, linhas: regs.map((r) => ({ key: r.key, nome: r.key })), histogramas: [{ key: `${L04}|d` }, { key: `${L04}|e` }],
      producao: [{ key: `${L04}|a`, lt: 1 }], solos: [{ key: `${L04}|e`, lt: 1 }] } as unknown as Base;
    const { base: out, ocultas } = deduplicar(base);
    expect(out.ofertas.map((o) => o.key)).toEqual([`${L04}|e`, 'outra|x']);
    expect(ocultas).toHaveLength(4);
    expect(out.linhas.map((l) => l.key)).toEqual([`${L04}|e`, 'outra|x']);
    expect(out.histogramas!.map((h) => h.key)).toEqual([`${L04}|e`]);
    expect(out.producao).toEqual([]); expect(out.solos).toHaveLength(1);
  });

  it('registros só com o dia: dia mais recente, depois maior revisão', () => {
    expect(maisNova(of('g|a', { rev: 2, mtime: '2026-10-29' }), of('g|b', { rev: 1, mtime: '2026-10-29' }))).toBeGreaterThan(0);
    expect(maisNova(of('g|a', { rev: 5, mtime: '2026-10-28' }), of('g|b', { rev: 1, mtime: '2026-10-29' }))).toBeLessThan(0);
    // um com hora e outro sem: compara pelo dia
    expect(maisNova(of('g|a', { rev: 1, mtime: '2026-10-29', mtime_ts: t(29, 23) }), of('g|b', { rev: 2, mtime: '2026-10-29' }))).toBeLessThan(0);
  });

  it('empate total: importada agora vence; depois a ordem da base', () => {
    const a = of('g|a'), b = of('g|b');
    expect(maisNova(b, a, new Set(['g|b']))).toBeGreaterThan(0);
    const base = { versao: 1, gerado_em: '', ofertas: [a, b], linhas: [] } as unknown as Base;
    expect(deduplicar(base).base.ofertas).toEqual([a]);
  });

  it('base sem duplicatas é devolvida sem alteração', () => {
    const base = { versao: 1, gerado_em: '', ofertas: [of('a|x'), of('b|x')], linhas: [] } as unknown as Base;
    expect(deduplicar(base).base).toBe(base);
  });

  it.skipIf(semFixture)('base de referência: 44 → 43 ofertas, sem LTs ou histogramas órfãos', () => {
    const pub = structuredClone(publicada) as unknown as Base;
    expect(pub.ofertas).toHaveLength(44); expect(pub.linhas).toHaveLength(77); expect(pub.histogramas).toHaveLength(43);
    const { base: out, ocultas } = deduplicar(pub);
    expect(out.ofertas).toHaveLength(43); expect(ocultas).toHaveLength(1);
    const porCod = (c: string) => out.ofertas.filter((o) => o.cod === c).length;
    expect(porCod('2026-007')).toBe(1); expect(porCod('2026-027')).toBe(2); expect(porCod('2026-028')).toBe(2);
    expect(out.ofertas.find((o) => o.cod === '2026-007')!.rev).toBe(2); // mesmo dia → maior revisão (Nobres R2)
    const keys = new Set(out.ofertas.map((o) => o.key));
    expect(out.linhas.every((l) => keys.has(l.key))).toBe(true);
    expect(out.histogramas!.every((h) => keys.has(h.key))).toBe(true);
  });
});
