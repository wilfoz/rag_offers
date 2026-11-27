// Extração da aba HT (histogramas mensais de mão de obra e equipamentos).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { extractHistograma, extractWorkbook, SHEETS } from '../src/lib/extract';
import { buildXLSX, type SheetDef } from '../src/lib/xlsxwrite';
import type { SheetMap } from '../src/lib/xlsxlite';

const SERIAL_OUT_2026 = 46325; // 30/10/2026
/** Aba HT sintética no layout do template: datas na linha 4 (D…), títulos na coluna B, nomes na coluna C */
function htMap(): SheetMap {
  const m: SheetMap = new Map(); const set = (r: number, c: number, v: string | number) => m.set(`${r},${c}`, v);
  [0, 31, 61, 92, 123].forEach((d, i) => set(4, 4 + i, SERIAL_OUT_2026 + d)); // out/26 … fev/27
  set(6, 2, 'HISTOGRAMA PERSONAL DIRECTO POR FUNCION'); set(6, 5, 10);
  set(230, 2, 'HISTOGRAMA EQUIPOS POR TIPO DE EQUIPO');
  set(231, 1, 1); set(231, 3, 'ESCAVADEIRA HIDRAULICA'); set(231, 5, 2); set(231, 6, 3);
  set(232, 1, 2); set(232, 3, 'CAMINHÃO  MUNCK'); set(232, 6, 1.26);
  set(233, 1, 3); set(233, 2, 54); set(233, 6, 1); // sem nome
  set(234, 1, 4); set(234, 3, 'GUINDASTE'); // sem valores
  set(433, 2, 'HISTOGRAMA PERSONAL INDIRECTO POR FUNCION');
  set(636, 2, 'HISTOGRAMA MANO DE OBRA POR ACTIVIDAD');
  set(637, 3, 'INDIRECTOS'); set(637, 5, 4); set(637, 6, 4.5); set(637, 7, 4);
  set(638, 3, 'PRELIMINARES');
  set(639, 3, 'OBRAS CIVILES'); set(639, 5, 6);
  set(640, 3, 'MONTAJE DE TORRES'); set(640, 6, 8);
  set(641, 3, 'TENDIDO DE CABLES'); set(641, 7, 12);
  set(642, 3, 'COMISIONAMIENTO');
  return m;
}

describe('extractHistograma', () => {
  it('lê atividades e tipos por mês, cortando meses vazios nas pontas', () => {
    const h = extractHistograma(htMap())!;
    expect(h.ini).toBe('2026-11'); // out/26 vazio é cortado
    expect(h.mo.ind).toEqual([4, 4.5, 4]); // nov, dez, jan (fev vazio é cortado)
    expect(h.mo.civ).toEqual([6, 0, 0]);
    expect(h.mo.mon).toEqual([0, 8, 0]);
    expect(h.mo.lan).toEqual([0, 0, 12]);
    expect(h.mo.pre).toEqual([0, 0, 0]);
    expect(h.eq['ESCAVADEIRA HIDRAULICA']).toEqual([2, 3, 0]);
    expect(h.eq['CAMINHÃO MUNCK']).toEqual([0, 1.3, 0]); // espaços normalizados, 1 casa decimal
    expect(h.eq['Equipamento cód. 54']).toEqual([0, 1, 0]);
    expect(h.eq).not.toHaveProperty('GUINDASTE'); // tipo sem valores
  });

  it('aba sem valores ou sem datas → sem histograma', () => {
    const vazio: SheetMap = new Map<string, string | number>([['4,4', SERIAL_OUT_2026], ['636,2', 'HISTOGRAMA MANO DE OBRA POR ACTIVIDAD'], ['637,3', 'INDIRECTOS']]);
    expect(extractHistograma(vazio)).toBeNull();
    expect(extractHistograma(new Map<string, string | number>([['636,2', 'HISTOGRAMA MANO DE OBRA POR ACTIVIDAD']]))).toBeNull();
  });
});

describe('extractWorkbook com e sem HT', () => {
  /** Planilha mínima com as cinco abas obrigatórias (vazias) e, opcionalmente, a HT */
  async function workbook(ht: SheetMap | null) {
    const empty = (name: string): SheetDef => ({ name, cols: [{ h: name, k: 'a' }], rows: [] });
    const sheets = Object.keys(SHEETS).filter((s) => s !== 'HT').map(empty);
    if (ht) {
      const maxR = Math.max(...[...ht.keys()].map((k) => +k.split(',')[0]));
      const rows = Array.from({ length: maxR - 1 }, (_, i) => Object.fromEntries(Array.from({ length: 10 }, (_, c) => [`c${c + 1}`, ht.get(`${i + 2},${c + 1}`)])));
      sheets.push({ name: 'HT', cols: Array.from({ length: 10 }, (_, c) => ({ h: c === 0 ? 'x' : '', k: `c${c + 1}` })), rows });
    }
    return new Uint8Array(await buildXLSX(sheets).arrayBuffer());
  }
  it('sem a aba HT: extrai normalmente, sem histograma', async () => {
    const x = extractWorkbook(await workbook(null));
    expect(x.histograma).toBeNull();
  });
  it('com a aba HT: histograma no resultado', async () => {
    const x = extractWorkbook(await workbook(htMap()));
    expect(x.histograma?.ini).toBe('2026-11');
    expect(x.histograma?.mo.lan).toEqual([0, 0, 12]);
  });
});

// Referência com a planilha real do Drive (pulado quando o arquivo não está acessível)
const DRIVE = 'G:/.shortcut-targets-by-id/1ChVJIaInitLfD6fJfUcG-UM2FMiCySeO/BRA-2026/2026-062 - LT - ISA ENERGIA - Jales - Votuporanga II/2 - Estudo de Custo/2.1 - Planilha Custo/R2/Calculo LT-ISA-JALES-VOTUPORANGAII-2026-062_R2_v00.xlsm';
describe.skipIf(!fs.existsSync(DRIVE))('planilha real 2026-062 R2', () => {
  it('nov/26–mai/27, pico de 135,5 pessoas em abr/27 e 8 equipamentos em nov/26', () => {
    const h = extractWorkbook(fs.readFileSync(DRIVE)).histograma!;
    expect(h.ini).toBe('2026-11');
    expect(h.mo.ind.length).toBe(7);
    const abr = 5; // nov dez jan fev mar abr
    expect(h.mo.ind[abr]).toBe(31.5); expect(h.mo.civ[abr]).toBe(7); expect(h.mo.lan[abr]).toBe(84); expect(h.mo.com[abr]).toBe(13);
    const total = (i: number) => (Object.values(h.mo) as number[][]).reduce((t, s) => t + s[i], 0);
    expect(total(abr)).toBe(135.5);
    expect(Math.max(...h.mo.ind.map((_, i) => total(i)))).toBe(135.5);
    expect(Object.values(h.eq).reduce((t, s) => t + s[0], 0)).toBe(8);
  }, 120000);
});
