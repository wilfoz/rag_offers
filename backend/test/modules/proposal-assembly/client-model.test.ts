import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildFacts, candidateKind, mappingPrompt, unfilledRows, validateSuggestions, type FactSet } from '../../../src/modules/proposal-assembly/domain/client-model.js';
import { readModelRows, setNumber, writeCells } from '../../../src/modules/proposal-assembly/infrastructure/xlsx-cells.js';

const set = (tag: FactSet['tag'], label: string): FactSet => ({
  tag, label, file: 'Calculo LT R3.xlsx', fileId: '70', revision: 'R3', lines: [{ number: 1, name: 'Trecho 1' }],
  groups: [
    { line: 1, sheet: 'R1', name: 'INGENIERIA', sale: 922033, source: 'R1!S29' },
    { line: 1, sheet: 'R1', name: 'TORRES (Cliente)', sale: 0, source: 'R1!S9' },
    { line: null, sheet: 'RT', name: 'TOTAL EPC', sale: 120000000, source: 'RT!S42' },
  ],
  activities: [{ line: 1, sheet: 'S1', group: 'TRABAJOS PRELIMINARES', name: 'CONFERÊNCIA TOPOGRAFICA', unit: 'km', quantity: 101.4, sale: 774902, source: { sale: 'S1!AG24', quantity: 'S1!E24' } }],
  schedule: [{ line: 1, sheet: 'CR1', name: 'Excavaciones tipo pila', start: 4, end: 8, source: { startMonth: 'CR1!F193', endMonth: 'CR1!G193' } }],
});

/** Planilha mínima: textos, uma fórmula, uma célula com estilo e vazia, e uma linha sem célula nas colunas de valor. */
function workbook(): Uint8Array {
  const sheet = `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`
    + `<row r="1" spans="2:4"><c r="B1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>`
    + `<row r="3" spans="2:4"><c r="B3" t="s"><v>3</v></c><c r="C3" s="5"/><c r="D3"><f>C3*2</f><v>0</v></c></row>`
    + `<row r="5"><c r="B5" t="s"><v>4</v></c></row>`
    + `</sheetData></worksheet>`;
  const ss = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + ['Item', 'Preço COM REIDI', 'Total', 'Engenharia/Projetos', 'Mobilização'].map((t) => `<si><t>${t}</t></si>`).join('') + `</sst>`;
  return zipSync({
    'xl/workbook.xml': strToU8(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="AB_LT" sheetId="1" r:id="rId1"/><sheet name="Oculta" sheetId="2" state="hidden" r:id="rId2"/></sheets><calcPr calcId="191029"/></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
    'xl/worksheets/sheet2.xml': strToU8(sheet),
    'xl/sharedStrings.xml': strToU8(ss),
    'xl/vbaProject.bin': new Uint8Array([1, 2, 3]),
  });
}

describe('modelo do cliente: domínio', () => {
  it('reconhece planilha de preços e cronograma pelo nome ou pasta', () => {
    expect(candidateKind('1- Documentos do Cliente/12 - Anexo XII_Planilha de Preços_LT_Leilão 01.2026.xlsx')).toBe('prices');
    expect(candidateKind('Quantitativo/LT-REGIAC-00-230-EV-EM-BOQ-0001-00E.xlsx')).toBe('prices');
    expect(candidateKind('Anexo III - Marcos Contratuais LT.xlsx')).toBe('schedule');
    expect(candidateKind('Cronograma.pdf')).toBeNull();
    expect(candidateKind('Matriz de Embalagem.xlsx')).toBeNull();
  });

  it('fatos com aba e célula; zeros ficam de fora; preços e cronograma separados', () => {
    const prices = buildFacts([set('C', 'com REIDI'), set('S', 'sem REIDI')], 'prices');
    expect(prices.map((f) => f.id)).toEqual(['C:R1!S29', 'C:RT!S42', 'C:S1!AG24', 'C:S1!E24', 'S:R1!S29', 'S:RT!S42', 'S:S1!AG24', 'S:S1!E24']);
    expect(prices[0]).toMatchObject({ label: '[com REIDI] L1 Trecho 1 · R1 · INGENIERIA · venda (R$)', value: 922033, sheet: 'R1', cell: 'S29', fileId: '70' });
    const schedule = buildFacts([set('V', 'planilha vigente')], 'schedule');
    expect(schedule.map((f) => [f.id, f.value])).toEqual([['V:CR1!F193', 4], ['V:CR1!G193', 8]]);
  });

  it('descarta fato inexistente, célula que não está vazia e repetição', () => {
    const facts = buildFacts([set('C', 'com REIDI')], 'prices');
    const rows = [{ sheet: 'AB_LT', row: 20, texts: [{ cell: 'C20', text: 'Engenharia/Projetos' }], emptyCells: ['G20', 'J20'] }];
    const { valid, dropped } = validateSuggestions([
      { sheet: 'AB_LT', cell: '$G$20', fact: 'C:R1!S29', reason: 'engenharia' },
      { sheet: 'AB_LT', cell: 'G20', fact: 'C:RT!S42', reason: 'repetida' },
      { sheet: 'AB_LT', cell: 'K20', fact: 'C:R1!S29', reason: 'célula de fórmula' },
      { sheet: 'AB_LT', cell: 'J20', fact: 'C:R9!Z1', reason: 'fato inventado' },
    ], facts, rows);
    expect(valid).toHaveLength(1);
    expect(valid[0]).toMatchObject({ cell: 'G20', rowText: 'Engenharia/Projetos', fact: { value: 922033 } });
    expect(dropped).toBe(3);
    expect(mappingPrompt('prices', 'Anexo XII.xlsx', rows, facts, null)).toContain('AB_LT!20: C20="Engenharia/Projetos" || vazias: G20,J20');
  });
});

describe('linhas do modelo sem valor', () => {
  it('só as irmãs das preenchidas, nas colunas que receberam valor', () => {
    const row = (r: number, text: string, empty: string[]) => ({ sheet: 'AB_LT', row: r, texts: [{ cell: `C${r}`, text }], emptyCells: empty });
    const rows = [row(4, 'Razão Social', ['D4', 'G4']), row(13, 'Item', []), row(18, 'Materiais', ['F18', 'G18']), row(19, 'SERVIÇOS', ['M19']),
      row(21, 'Mobilização', ['F21', 'G21']), row(24, 'Montagem', ['F24', 'G24']), row(30, 'Depois', ['G30'])];
    expect(unfilledRows(rows, [{ sheet: 'AB_LT', cell: 'G18' }, { sheet: 'AB_LT', cell: 'G24' }])).toEqual(['AB_LT!21 (Mobilização): G21 sem valor']);
  });
});

describe('modelo do cliente: leitura e gravação da planilha', () => {
  it('linhas com texto, células vazias à direita do texto; fórmula e aba oculta ficam de fora', () => {
    const { rows } = readModelRows(workbook(), { maxSheets: 10, maxRows: 100, maxCols: 30 });
    expect(rows.map((r) => [r.sheet, r.row, r.emptyCells])).toEqual([['AB_LT', 1, []], ['AB_LT', 3, ['C3']], ['AB_LT', 5, ['C5', 'D5']]]);
  });

  it('grava só os valores pedidos, mantém estilo, macros e fórmulas, e pede recálculo ao abrir', () => {
    const out = unzipSync(writeCells(workbook(), [{ sheet: 'AB_LT', cell: 'C3', value: 922033.5 }, { sheet: 'AB_LT', cell: 'C5', value: 4 }, { sheet: 'AB_LT', cell: 'C4', value: 7 }]));
    const xml = strFromU8(out['xl/worksheets/sheet1.xml']);
    expect(xml).toContain('<c r="C3" s="5"><v>922033.5</v></c><c r="D3"><f>C3*2</f>');
    expect(xml).toContain('<row r="4"><c r="C4"><v>7</v></c></row><row r="5"><c r="B5" t="s"><v>4</v></c><c r="C5"><v>4</v></c></row>');
    expect(strFromU8(out['xl/worksheets/sheet2.xml'])).not.toContain('922033.5');
    expect(strFromU8(out['xl/workbook.xml'])).toContain('<calcPr calcId="191029" fullCalcOnLoad="1"/>');
    expect([...out['xl/vbaProject.bin']]).toEqual([1, 2, 3]);
    expect(() => setNumber(strFromU8(unzipSync(workbook())['xl/worksheets/sheet1.xml']), 'D3', 1)).toThrow(/fórmula/);
  });

  it('linha existente: a célula nova entra na ordem das colunas e amplia o intervalo', () => {
    const xml = setNumber('<sheetData><row r="1" spans="2:3"><c r="B1"><v>1</v></c><c r="D1"><v>2</v></c></row></sheetData>', 'C1', 9);
    expect(xml).toBe('<sheetData><row r="1" spans="2:3"><c r="B1"><v>1</v></c><c r="C1"><v>9</v></c><c r="D1"><v>2</v></c></row></sheetData>');
    expect(setNumber('<sheetData><row r="1" spans="2:3"><c r="B1"><v>1</v></c></row></sheetData>', 'F1', 3)).toContain('spans="2:6"');
  });
});

const ENGIE = path.resolve(__dirname, '..', '..', '..', '..', 'data', 'propostas', 'BRA-2026', '2026-050 - LT - ENGIE - Asa Branca', '1- Documentos do Cliente', '02 - 06.04.2026', '12 - Anexo XII_Planilha de Preços_LT_Leilão 01.2026.xlsx');

describe.skipIf(!fs.existsSync(ENGIE))('modelo real da ENGIE (Anexo XII)', () => {
  it('as células de valor por trecho aparecem como vazias; as de fórmula não', () => {
    const before = fs.readFileSync(ENGIE);
    const { rows } = readModelRows(new Uint8Array(before), { maxSheets: 12, maxRows: 400, maxCols: 60 });
    const row20 = rows.find((r) => r.sheet === 'AB_LT' && r.row === 20)!;
    expect(row20.texts.map((t) => t.text)).toContain('Engenharia/Projetos');
    expect(row20.emptyCells).toEqual(expect.arrayContaining(['F20', 'G20']));
    expect(row20.emptyCells).not.toContain('J20');
    expect(fs.readFileSync(ENGIE).equals(before)).toBe(true);
  });
});
