// Extração do cronograma de serviços (abas CRn), dos solos (aba Suelos) e das UFs (aba Datos).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { extractCronograma, extractDatos, extractSuelos, extractWorkbook, SHEETS } from '../src/lib/extract';
import { buildXLSX, type SheetDef } from '../src/lib/xlsxwrite';
import type { SheetMap } from '../src/lib/xlsxlite';
import { fixture as publicada } from './fixture';
import type { Base } from '../src/types';

type Cel = [number, number, string | number];
const mapa = (cels: Cel[]): SheetMap => new Map(cels.map(([r, c, v]) => [`${r},${c}`, v]));
const AR = 44;
const A = 1, B = 2, C = 3, D = 4, E = 5, F = 6, G = 7, J = 10, L = 12, M = 13, N = 14;

/** Aba Datos no layout do template (Lote 04: LT 1 entre PR e MS; LT 2 só no MS; LT 3 sem UF) */
const datos = (): SheetMap => mapa([
  [4, B, 'ID'], [4, C, 'TENSION'], [4, D, 'INSTALACIÓN'], [4, 7, 'LONGITUD'], [4, J, 'ESTADOS DESTINO DEL SUMINISTRO'],
  [6, B, 1], [6, C, 525], [6, D, 'Rio Brilhante - Sarandi C1-C2-CD '], [6, 7, 307], [6, 9, 307.492], [6, J, 'PR'], [6, 11, 0.49], [6, M, 'MS'], [6, N, 0.51],
  [7, B, 2], [7, C, 525], [7, D, 'Chapadão - Rio Brilhante C1'], [7, 9, 336.621], [7, J, 'MS'], [7, 11, 1],
  [8, B, 3], [8, C, 230], [8, D, 'LT sem UF'], [8, 9, 10], [8, 17, 'PR'],
  [9, B, 4], [10, B, 5],
  [16, B, 'Longitud Total'], [16, 9, 654],
]);

/** Bloco da aba Suelos (cabeçalho, linhas de solo, total) */
function suelos(): SheetMap {
  const cel: Cel[] = [
    [4, C, 1], [6, D, 'Numero total de torres :'], [6, F, 15], [9, C, 'Suelo'], [9, D, 'Tipo fundación'], [9, E, 'Tipo estructura'], [9, G, 'Qty'],
    [10, C, 'I'], [10, D, '4 x Pilas '], [10, E, 'RS4SL'], [10, F, 0.33], [10, G, 5],
    [11, C, 'IV'], [11, D, '1 x Mastro pila 4 x Tirantes pilas '], [11, E, 'RRSL'], [11, F, 0.67], [11, G, 10],
    [11, J, 'II'], [11, 11, 'Bueno'], // tabela de descrição ao lado não entra
    [12, C, 'III'], [12, D, '4 x Pilas'], [12, F, '#DIV/0!'],      // sem torres
    [20, F, 1], [20, G, 15],                                          // total
    // bloco 2 vazio (oferta de 1 LT)
    [43, C, 2], [45, D, 'Numero total de torres :'], [48, C, 'Suelo'], [49, F, '#DIV/0!'], [49, J, 'I'],
  ];
  return mapa(cel);
}

/** Aba CR no layout do template: seção (B), subgrupos (C), atividade (C/G/J/N), equipe (A) + linha seguinte (F, G, L) */
function cr(escala: 'Semana' | 'Mes'): SheetMap {
  const dias = escala === 'Mes' ? 22 : 5.5;
  return mapa([
    [2, B, 'CRONOGRAMA DE SERVICIOS'], [2, 11, 'Escala :'], [2, L, escala], [2, M, dias], [3, AR, 46325],
    // avanço financeiro (mil R$) nas colunas AR… das linhas de seção: preliminares em M1, civil M3–M5, montagem M10/M12
    [52, AR, 1.5], [52, AR + 1, 0], [96, AR + 2, 10], [96, AR + 3, 30], [96, AR + 4, 60],
    [527, AR + 9, 50], [527, AR + 10, -3], [527, AR + 11, 50],
    [4, B, 1], [4, C, 'L.T. 230 kV Teste'],
    [52, B, 'PRELIMINARES'], [53, C, 'TOPOGRAFÍA'],
    [54, C, 'Longitud de línea'], [54, F, 120.5], [54, G, 'km'],
    [55, C, 'Torres totales'], [55, F, 400], [55, G, 'torres'],
    [57, C, 'Conferencia de perfil y replanteo'], [57, F, 125], [57, G, 'km'], [57, J, 120.5], [57, N, 'BRL/km'],
    [60, A, 1], [60, C, 'Equipo de conferencia de perfil'], [61, C, 1], [61, F, 1], [61, G, 6], [61, L, 6],
    [62, A, 1], [62, C, 'Equipo de conferencia de perfil'], [63, C, 1], [63, F, 1], [63, G, 6], [63, L, 6],
    [64, A, 1], [64, C, 'Equipo de conferencia de perfil'], [65, C, 1], [65, F, 1], // não alocada (sem fim/duração)
    [66, A, 'Insertar aquí nuevos equipos'],
    [96, B, 'OBRAS CIVILES'], [97, B, 'Insertar aquí nuevos equipos'], [183, C, 'FUNDACIONES'], [185, C, 'Fundaciones tipo pila'],
    [186, C, 'Torres con fundación tipo pila'], [186, F, 400], [186, G, 'torres'],
    [189, C, 'Excavaciones tipo pila'], [189, F, 410], [189, G, 'torre'], [189, J, 400], [189, N, 'BRL/torre'],
    [192, A, 12], [192, C, 'Equipo excavación pilas'], [193, C, 1], [193, F, 3], [193, G, 8], [193, L, 6],
    [194, A, 12], [194, C, 'Equipo excavación pilas'], [195, C, 1], [195, F, 5], [195, G, 10], [195, L, 6],
    [447, C, 'Equipos generales'],
    [449, C, 'Corte, doblado y transporte de acero'], [449, G, 'torre'], [449, J, 400], [449, N, 'BRL/torre'],
    [452, A, 16], [452, C, 'Equipo de doblado'], [453, C, 1], [453, F, 2], [453, G, 12], [453, L, 11],
    [527, B, 'MONTAJE DE TORRES'],
    [530, C, 'Torres autoportante'], [530, F, 1200], [530, G, 'ton'], [530, J, 400], [530, 11, 'torres'],
    [613, C, 'MONTAJE DE TORRES AUTOPORTANTES'],
    [631, C, 'Izado de torres autoportantes'], [631, G, 'torre'], [631, J, 400], [631, N, 'BRL/torre'],
    [632, C, ' + Desmanelamento (9 torres).'], [632, G, 'ton'], [632, J, 1200], [632, N, 'BRL/ton'],   // 2ª unidade, não é atividade
    [634, A, 42], [634, C, 'Equipo de izado'], [635, C, 1], [635, F, 5], [635, G, 14], [635, L, 10],
    [655, C, 'REVISIÓN DE TORRES'],
    [657, C, 'Revisión de torres previa a tendido'], [657, G, 'torre'], [657, J, 400], [657, N, 'BRL/torre'],
    [660, A, 45], [660, C, 'Equipo de revisión'], [661, C, 1], [661, F, 14], [661, G, 16], [661, L, 3],
    [670, B, 'TENDIDO DE CABLES'], [697, C, 'TENDIDO DE CABLES'],
    [757, C, 'Lanzamiento de conductores'], [757, G, 'km'], [757, J, 120.5], [757, N, 'BRL/km'],
    [760, A, 59], [760, C, 'Equipo de tendido'], [761, C, 17], [761, F, 26], [761, G, 32], [761, L, 7],
    [762, A, 59], [762, C, 'Equipo de tendido'], [763, C, 17], [763, F, 26], [763, G, 32], [763, L, 7],
    [764, A, 59], [764, C, 'Equipo de tendido'], [765, C, 17], [765, F, 26], [765, G, 31], [765, L, 6],
  ]);
}

describe('extractDatos', () => {
  it('lê nº, tensão, nome, extensão escolhida e UFs com fração; ignora linhas vazias', () => {
    const d = extractDatos(datos());
    expect(d.map((x) => x.lt)).toEqual([1, 2, 3]);
    expect(d[0]).toEqual({ lt: 1, kv: 525, nome: 'Rio Brilhante - Sarandi C1-C2-CD', km: 307.492, ufs: [{ uf: 'PR', f: 0.49 }, { uf: 'MS', f: 0.51 }] });
    expect(d[1].ufs).toEqual([{ uf: 'MS', f: 1 }]);
    expect(d[2].ufs).toEqual([]); // a coluna Q não é UF da LT
  });
});

describe('extractSuelos', () => {
  it('lê solo, fundação, estrutura e torres do bloco; ignora bloco vazio, #DIV/0! e a tabela ao lado', () => {
    expect(extractSuelos(suelos())).toEqual([{ lt: 1, itens: [
      { solo: 'I', fund: '4 x Pilas', estr: 'RS4SL', torres: 5 },
      { solo: 'IV', fund: '1 x Mastro pila 4 x Tirantes pilas', estr: 'RRSL', torres: 10 },
    ] }]);
  });
});

describe('extractCronograma', () => {
  it('escala mensal: período das equipes alocadas, seção, subgrupos e peso de torres', () => {
    const c = extractCronograma(cr('Mes'))!;
    expect(c).toMatchObject({ nome: 'L.T. 230 kV Teste', km: 120.5, torres: 400, ton: 1200, escala: 'mes', diasUnid: 22 });
    const a = (nome: string) => c.ativ.find((x) => x.nome === nome)!;
    expect(a('Conferencia de perfil y replanteo')).toEqual({ sec: 'PRELIMINARES', grp: 'TOPOGRAFÍA', sub: '', nome: 'Conferencia de perfil y replanteo', ud: 'km', qtd: 120.5, eq: 2, ini: 1, fim: 6 });
    expect(a('Excavaciones tipo pila')).toMatchObject({ sec: 'OBRAS CIVILES', grp: 'FUNDACIONES', sub: 'Fundaciones tipo pila', eq: 2, ini: 3, fim: 10 });
    expect(a('Corte, doblado y transporte de acero')).toMatchObject({ grp: 'FUNDACIONES', sub: 'Equipos generales' });
    expect(a('Izado de torres autoportantes')).toMatchObject({ grp: 'MONTAJE DE TORRES AUTOPORTANTES', qtd: 400, eq: 1, ini: 5, fim: 14 });
    expect(a('Lanzamiento de conductores')).toMatchObject({ sec: 'TENDIDO DE CABLES', eq: 3, ini: 26, fim: 32 });
    expect(c.ativ.some((x) => x.nome.startsWith('+'))).toBe(false);
    expect(c.ativ.some((x) => /insertar/i.test(x.sec))).toBe(false);
  });
  it('avanço financeiro das macroatividades (colunas AR…CY) e data da 1ª coluna (AR3)', () => {
    const c = extractCronograma(cr('Mes'))!;
    expect(c.d0).toBe('2026-10-30');
    expect(c.fin).toEqual({ pre: { i0: 1, v: [1.5] }, civ: { i0: 3, v: [10, 30, 60] }, mon: { i0: 10, v: [50, 0, 50] } }); // sem tendido/comissionamento
  });
  it('cronograma sem valores nas colunas AR…CY → sem curvas', () => {
    const m = cr('Mes'); for (const k of [...m.keys()]) if (+k.split(',')[1] >= AR) m.delete(k);
    const c = extractCronograma(m)!;
    expect(c.fin).toBeUndefined(); expect(c.d0).toBeUndefined();
  });
  it('escala semanal: 5,5 dias por semana', () => {
    expect(extractCronograma(cr('Semana'))).toMatchObject({ escala: 'semana', diasUnid: 5.5 });
  });
  it('aba sem atividades → null', () => {
    expect(extractCronograma(mapa([[2, 11, 'Escala :'], [2, L, 'Mes'], [2, M, 22]]))).toBeNull();
  });
});

describe('extractWorkbook com Datos, Suelos e CRn', () => {
  const toSheet = (name: string, m: SheetMap | null): SheetDef => {
    if (!m) return { name, cols: [{ h: name, k: 'a' }], rows: [] };
    const maxR = Math.max(...[...m.keys()].map((k) => +k.split(',')[0]));
    const rows = Array.from({ length: maxR - 1 }, (_, i) => Object.fromEntries(Array.from({ length: 16 }, (_, c) => [`c${c + 1}`, m.get(`${i + 2},${c + 1}`)])));
    return { name, cols: Array.from({ length: 16 }, (_, c) => ({ h: String(m.get(`1,${c + 1}`) ?? (c === 0 ? 'x' : '')), k: `c${c + 1}` })), rows };
  };
  async function workbook(extra: SheetDef[]) {
    const obrig = Object.keys(SHEETS).filter((s) => !['HT', 'Datos', 'Suelos'].includes(s)).map((s) => toSheet(s, null));
    return new Uint8Array(await buildXLSX([...obrig, ...extra]).arrayBuffer());
  }
  it('lê as CRn das LTs de Datos e junta nome/tensão/UFs por nº de LT', async () => {
    const x = extractWorkbook(await workbook([toSheet('Datos', datos()), toSheet('Suelos', suelos()), toSheet('CR1', cr('Mes')), toSheet('CR4', cr('Mes'))]));
    expect(x.producao.map((p) => p.lt)).toEqual([1]); // CR4 não é LT de Datos; CR2/CR3 não existem
    expect(x.producao[0]).toMatchObject({ lt: 1, kv: 525, nome: 'Rio Brilhante - Sarandi C1-C2-CD', km: 120.5, escala: 'mes' });
    expect(x.solos).toEqual([{ lt: 1, ufs: [{ uf: 'PR', f: 0.49 }, { uf: 'MS', f: 0.51 }], itens: expect.any(Array) }]);
    expect(x.avisos).toEqual([]);
  });
  it('planilha sem Datos, Suelos e CR: campos comerciais como antes, sem produção nem solos', async () => {
    const x = extractWorkbook(await workbook([]));
    expect(x.producao).toEqual([]); expect(x.solos).toEqual([]); expect(x.linhas).toEqual([]);
  });
});

/* ---- planilhas reais (opcional): LT_AMOSTRAS = pasta com cópias locais, ou o Drive para Desktop ---- */
const RAIZ = 'G:/.shortcut-targets-by-id/1ChVJIaInitLfD6fJfUcG-UM2FMiCySeO/BRA-2026';
const LOTE04 = 'Calculo LT-CELEO-LOTE-04-2026-XXX_R2_COM REIDI BR-HE-V01.xlsm';
const R024 = 'Calculo LT - ISA - RP - SB D OESTE - 2026-024_R1.xlsm';
const achar = (nome: string, drive: string): string | null => {
  const local = process.env.LT_AMOSTRAS ? path.join(process.env.LT_AMOSTRAS, nome) : null;
  if (local && fs.existsSync(local)) return local;
  const d = path.join(RAIZ, drive, nome); return fs.existsSync(d) ? d : null;
};
const lote04 = achar(LOTE04, '004-2026/4 - Estudo de Custo/Lote 04/2 - Estudo de Custo/2.1 - Planilha Custo/Escala 6 x 1');
const r024 = achar(R024, '2026-024 - LT - ISA ENERGIA - Ribeirão Preto - Santa Bárbara D´Oeste/2 - Estudo de Custo/2.1 - Planilha Custo/R1');

describe.skipIf(!lote04 || !publicada)('planilha real Lote 04 R2', () => {
  it('cronograma mensal, solos e UFs da LT 1; linhas de LT iguais às da base de referência', () => {
    const x = extractWorkbook(fs.readFileSync(lote04!));
    const p = x.producao.find((l) => l.lt === 1)!;
    expect(p).toMatchObject({ escala: 'mes', diasUnid: 22, km: 307.492, torres: 627, ton: 16673.98 });
    expect(p.ativ.find((a) => a.nome === 'Lanzamiento de conductores')).toMatchObject({ qtd: 307.492, ini: 26, fim: 32 });
    // avanço financeiro: obras civis de M18 a M25 (83.072 mil R$), 1º mês 1.712,67 → 2,06% de 627 torres ≈ 12,9 torres
    expect(p.d0).toBe('2026-10-30');
    expect(p.fin!.civ!.i0).toBe(18); expect(p.fin!.civ!.v).toHaveLength(8);
    expect(Math.round(p.fin!.civ!.v.reduce((s, v) => s + v, 0))).toBe(83072);
    expect(Object.keys(p.fin!).sort()).toEqual(['civ', 'com', 'lan', 'mon', 'pre']);
    const s = x.solos.find((l) => l.lt === 1)!;
    expect(s.ufs).toEqual([{ uf: 'PR', f: 0.49 }, { uf: 'MS', f: 0.51 }]);
    expect(s.itens.reduce((t, i) => t + i.torres, 0)).toBe(627);
    expect(s.itens).toContainEqual({ solo: 'I', fund: '4 x Pilas', estr: 'RS4SL', torres: 1 });
    expect(s.itens).toContainEqual({ solo: 'E', fund: '4 x Estacas concreto', estr: 'RS4SL', torres: 56 });
    // paridade: a extração comercial não mudou
    const ref = (publicada as unknown as Base).ofertas.find((o) => o.arq === LOTE04)!;
    const lsRef = (publicada as unknown as Base).linhas.filter((l) => l.key === ref.key);
    expect(x.linhas.map((l) => [Math.round(l.km * 100) / 100, l.torres])).toEqual(lsRef.map((l) => [l.km, l.tor]));
  }, 120000);
});

describe.skipIf(!r024)('planilha real 2026-024 R1', () => {
  it('cronograma semanal com 5,5 dias por semana e solos em SP', () => {
    const x = extractWorkbook(fs.readFileSync(r024!));
    expect(x.producao[0]).toMatchObject({ lt: 1, kv: 440, escala: 'semana', diasUnid: 5.5, torres: 9, d0: '2026-03-01' });
    expect(x.producao[0].fin!.mon).toEqual({ i0: 6, v: [463.3, 320.394, 346.05] });
    expect(x.solos[0].ufs[0]).toEqual({ uf: 'SP', f: 1 });
  }, 120000);
});
