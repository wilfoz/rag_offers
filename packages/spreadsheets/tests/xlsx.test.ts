import { describe, expect, it } from 'vitest';
import { buildXLSX, baseToXLSX } from '../src/lib/xlsxwrite';
import { readSheets } from '../src/lib/xlsxlite';
import { fixture as base, semFixture } from './fixture';
import type { Base } from '../src/types';

const buf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('xlsxwrite ↔ xlsxlite', () => {
  it('ida e volta preserva texto, números e acentos', async () => {
    const rows = [{ a: 'Itabaiana – Jardim', b: 1234.5 }, { a: 'Ação & <teste>', b: -0.25 }];
    const x = await buf(buildXLSX([{ name: 'T1', cols: [{ h: 'Nome', k: 'a' }, { h: 'Valor', k: 'b', f: 'dec' }], rows }]));
    const { sheetNames, sheets } = readSheets(x, { T1: { maxRow: 5, maxCol: 3 } });
    expect(sheetNames).toContain('T1');
    expect(sheets.T1.get('1,1')).toBe('Nome');
    expect(sheets.T1.get('2,1')).toBe('Itabaiana – Jardim');
    expect(sheets.T1.get('3,1')).toBe('Ação & <teste>');
    expect(sheets.T1.get('2,2')).toBeCloseTo(1234.5);
  });
  it.skipIf(semFixture)('exporta a base publicada', async () => {
    const x = await buf(baseToXLSX(base as unknown as Base));
    expect(x.length).toBeGreaterThan(5000);
    expect(x[0]).toBe(0x50); // "PK"
  });
});
