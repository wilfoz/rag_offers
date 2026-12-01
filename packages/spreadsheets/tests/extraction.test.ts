// Extração pelo mapa declarativo com planilhas sintéticas (add-cost-workbook-extraction, tarefas 2.2 a 2.4).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openWorkbookReader } from '../src/extraction/reader';
import { extractCostWorkbook } from '../src/extraction/extract-cost-workbook';
import { loadExtractionMap, validateExtractionMap } from '../src/extraction/extraction-map';
import { buildWorkbook, datosSheet, type SheetFixture } from './synthetic-workbook';

const RT = (sale: number | { error: string } = 510000000): SheetFixture => ({
  C6: 'LOTE 02', D6: 'COSTO NETO', S6: 'VENTA',
  C8: 'SUMINISTROS', C9: 'TORRES', D9: 0, S9: 0, C24: 'SEÑALIZACIÓN', D24: 1816550, S24: 2611919,
  C27: 'SUBTOTAL SUMINISTROS', D27: 1834275, S27: 2641878,
  C28: 'SERVICIOS', C29: 'INGENIERIA', D29: 2662635, S29: 3753797,
  C36: 'SUBTOTAL SERVICIOS', D36: 361267080, S36: 507358122,
  C42: 'TOTAL EPC', D42: 363101355, S42: sale,
  C47: 'Longitud de la Líneas', D47: 349.6236,
});

const K = (shift = 0): SheetFixture => {
  const r = (n: number) => n + shift;
  return {
    E4: 1, F4: 2, G4: 3, H4: 4, O4: 'RESUMEN',
    [`C${r(38)}`]: 'CONTINGENCIAS', [`E${r(38)}`]: 0.03, [`F${r(38)}`]: 0.03, [`G${r(38)}`]: 0.04, [`H${r(38)}`]: 0.9, [`O${r(38)}`]: 0.0332,
    [`C${r(45)}`]: 'MARGEN ESPAÑA', [`E${r(45)}`]: 0.15, [`O${r(45)}`]: 0.1432,
    [`C${r(57)}`]: 'Coeficiente venta F.D.', [`E${r(57)}`]: 1.3405, [`O${r(57)}`]: 1.404,
  };
};

const BDI: SheetFixture = { B2: 'Venta contrato', F2: 510000000, B19: 'Margen y beneficio bruto proyecto', E19: 0.1959, F19: 99884570, A37: 'CONSOLIDADO', B33: 'Beneficio antes de impuestos (BAI)', F33: -19890000, B38: 'Beneficio antes de impuestos (BAI)', F38: 65969570, B40: 'BDI Final', E40: 0.0819, F40: 41749816 };

function baseWorkbook(extra: Record<string, SheetFixture> = {}, opts: { sale?: number | { error: string }; shiftK?: number } = {}) {
  return buildWorkbook({
    'Info&Cond': { E6: 'NOMBRE DEL LEILÃO :', U6: 'LEILAO-004-2025', E10: 'CLIENTE :', U10: 'CELEO' },
    Datos: datosSheet([[1, 500, 'Medeiros Neto II – João Neiva 2', 101.4356], [2, 500, 'Trecho 2', 172.7696], [3, 500, 'João Neiva 2 – Viana 2', 75.4184]]),
    RT: RT(opts.sale), BDI, K: K(opts.shiftK),
    R1: { C48: 'Longitud de la Línea', D48: 101.4356 },
    R2: { C48: 'Longitud de la Línea', D48: 180.2 },
    R3: { C48: 'Longitud de la Línea', D48: 75.4184 },
    CR1: {}, CR2: {}, CR3: {}, CR4: { C10: 'Atividade de uma linha que não existe' },
    Conductores: { B4: 'LINEA', C4: 'NOMBRE', E4: 'AAAC 829 Liga 1120', B7: 1, C7: 'LT 1', E7: 2155, B8: 2, E8: 3670, B9: 3, E9: 0 },
    ...extra,
  });
}

describe('mapa de extração', () => {
  it('o mapa versionado é válido e cobre as abas oficiais, as de resumo e as de engenharia', () => {
    const m = loadExtractionMap();
    expect(validateExtractionMap(m)).toEqual([]);
    const sheets = m.sheets.map((s) => s.sheet);
    for (const s of ['Info&Cond', 'Datos', 'RT', 'R{n}', 'S{n}', 'CR{n}', 'HT', 'H{n}', 'DT', 'D{n}', 'BDI', 'K', 'DesEquipos',
      'Condutores', 'CG', 'Torres', 'Cadenas', 'Suelos', 'Fundaciones', 'Accesos', 'Limpieza', 'Travessias', 'Canteiros', 'Precip']) expect(sheets).toContain(s);
    expect(m.sheets.find((s) => s.sheet === 'Condutores')!.aliases).toContain('Conductores');
    expect(m.sheets.find((s) => s.sheet === 'DesEquipos')!.read).toBe('stream');
  });

  it('acusa coluna e endereço inválidos', () => {
    const m = loadExtractionMap();
    const bad = { ...m, sheets: [{ ...m.sheets[0], fields: [{ key: 'x', label: 'X', column: 'e1', address: 'Z' }] }] };
    expect(validateExtractionMap(bad as never).join(' ')).toMatch(/coluna inválida.*endereço inválido/);
  });
});

describe('leitor', () => {
  it('distingue erro de fórmula de texto e lê o modo de cálculo', () => {
    const wb = openWorkbookReader(buildWorkbook({ A: { A1: { error: '#REF!' }, A2: '#REF!', A3: 7 } }, { calcMode: 'manual' }));
    const s = wb.read({ A: { rows: 10, cols: 5 } }).A;
    expect(s.cell(1, 1)).toMatchObject({ v: '#REF!', error: '#REF!' });
    expect(s.number(1, 1)).toBeNull();
    expect(s.cell(3, 1)?.error).toBeUndefined();
    expect(wb.calcMode).toBe('manual');
  });

  it('lê uma aba por fluxo, linha a linha, e para quando pedido', () => {
    const cells: SheetFixture = {};
    for (let r = 1; r <= 5000; r++) { cells[`A${r}`] = r; cells[`B${r}`] = `linha ${r}`; }
    const wb = openWorkbookReader(buildWorkbook({ Grande: cells }));
    let n = 0; let total = 0;
    expect(wb.readStream('Grande', 5, (r, cs) => { n++; total += cs.length; void r; })).toBe(true);
    expect([n, total]).toEqual([5000, 10000]);
    let last = 0;
    wb.readStream('Grande', 5, (r) => { last = r; return r < 100; });
    expect(last).toBe(100);
    expect(wb.readStream('Inexistente', 5, () => undefined)).toBe(false);
  });

  it('abre o arquivo só para leitura: tamanho e data de modificação não mudam', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extraction-'));
    const file = path.join(dir, 'Calculo LT-teste.xlsm');
    fs.writeFileSync(file, baseWorkbook());
    const before = fs.statSync(file);
    extractCostWorkbook(file);
    const after = fs.statSync(file);
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('extração', () => {
  it('registra as linhas de Datos e associa as séries; abas de séries sem linha não são lidas', () => {
    const x = extractCostWorkbook(baseWorkbook());
    expect(x.lines.map((l) => [l.number, l.datosLengthKm])).toEqual([[1, 101.4356], [2, 172.7696], [3, 75.4184]]);
    expect(x.lines[2].sheets).toMatchObject({ CR: 'CR3', R: 'R3' });
    expect(x.lines[0].source.datosLengthKm).toBe('Datos!I6');
    expect(x.sheets.expected).not.toContain('CR4');
    expect(x.schedule.some((a) => a.sheet === 'CR4')).toBe(false);
  });

  it('grava a extensão de R{n} (fonte oficial) e registra a divergência com Datos', () => {
    const x = extractCostWorkbook(baseWorkbook());
    const f = x.findings.filter((o) => o.kind === 'length_mismatch');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ sheet: 'R2', cell: 'D48' });
    expect(f[0].detail).toMatch(/usada a de R2/);
    expect(x.lines[1]).toMatchObject({ lengthKm: 180.2, datosLengthKm: 172.7696, lengthSource: 'R2' });
    expect(x.lines[1].source.lengthKm).toBe('R2!D48');
  });

  it('sem extensão em R{n}, usa a de Datos e avisa', () => {
    const x = extractCostWorkbook(baseWorkbook({ R3: { C48: 'Longitud de la Línea' } }));
    expect(x.lines[2]).toMatchObject({ lengthKm: 75.4184, lengthSource: 'Datos' });
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'warning', sheet: 'R3' }));
  });

  it('lê os riscos de Risk{n} por categoria, com classe, ponderação e extra custo', () => {
    const risk: SheetFixture = {
      J5: 'COSTE:', L5: 100041197, D7: 'Situación en propuesta', E7: 'Riesgos perceptibles', H7: 'Riesgo', J7: 'Impacto ponderado', L7: 'Extra coste',
      J9: 0.03, L9: 1856647, B10: 'FUNDIARIO', C11: 'Coste de las desapropiaciones', D11: 'La responsabilidad es de ELECNOR.', G11: 0, H11: 'Ninguno', J11: 0,
      B30: 'SERVICIOS', C32: 'Caminos de acceso', D32: 'Empeoramiento de caminos', E32: 'Incremento del 15%', G32: 0.0041, H32: 'Alto', I32: 0.75, J32: 545373, L32: 409029, M32: 0.0041,
      N40: 'Torre tipo 500 kV AT (SBAT)', Q40: 0,
    };
    const x = extractCostWorkbook(baseWorkbook({ Risk1: risk }));
    const r = x.rows.filter((i) => i.table === 'risks');
    expect(r.map((i) => [i.section, i.name])).toEqual([['FUNDIARIO', 'Coste de las desapropiaciones'], ['SERVICIOS', 'Caminos de acceso']]);
    expect(r[1]).toMatchObject({ category: 'risks', line: 1, values: { rating: 'Alto', weighting: 0.75, extra_cost: 409029 } });
    expect(r[1].source.extra_cost).toBe('Risk1!L32');
    expect(x.fields.find((c) => c.sheet === 'Risk1' && c.key === 'total_extra_cost')).toMatchObject({ value: 1856647, source: 'Risk1!L9' });
  });

  it('lê custo e venda por grupo, subtotais e total de RT, com a célula de origem', () => {
    const x = extractCostWorkbook(baseWorkbook());
    const rt = x.rows.filter((i) => i.sheet === 'RT');
    const total = rt.find((i) => i.kind === 'total')!;
    expect(total.values).toMatchObject({ net_cost: 363101355, sale: 510000000 });
    expect(total.source.sale).toBe('RT!S42');
    expect(rt.find((i) => i.name === 'SEÑALIZACIÓN')).toMatchObject({ section: 'SUMINISTROS', kind: 'item' });
    expect(rt.find((i) => i.name === 'SUBTOTAL SERVICIOS')).toMatchObject({ section: 'SERVICIOS', kind: 'subtotal' });
  });

  it('grava erro de fórmula como indisponível, com o tipo do erro, e nunca como zero', () => {
    const x = extractCostWorkbook(baseWorkbook({}, { sale: { error: '#REF!' } }));
    const total = x.rows.find((i) => i.sheet === 'RT' && i.kind === 'total')!;
    expect(total.values.sale).toBeNull();
    expect(total.errors).toEqual({ sale: '#REF!' });
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'formula_error', sheet: 'RT', cell: 'S42', found: '#REF!' }));
  });

  it('lê a aba K pela posição do rótulo quando as linhas estão deslocadas e registra a diferença', () => {
    const x = extractCostWorkbook(baseWorkbook({}, { shiftK: 1 }));
    const cf = x.fields.filter((c) => c.sheet === 'K' && c.key === 'sale_coefficient_direct_billing');
    expect(cf.find((c) => c.line === null)).toMatchObject({ value: 1.404, source: 'K!O58' });
    expect(cf.find((c) => c.line === 1)).toMatchObject({ value: 1.3405 });
    // A coluna da linha 4 (sem linha em Datos) não é registrada.
    expect(x.fields.some((c) => c.sheet === 'K' && c.line === 4)).toBe(false);
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'position_mismatch', sheet: 'K', expected: 'C57', found: 'C58' }));
  });

  it('lê o BAI consolidado (abaixo de CONSOLIDADO), e não o da Espanha', () => {
    const x = extractCostWorkbook(baseWorkbook());
    expect(x.fields.find((c) => c.sheet === 'BDI' && c.key === 'ebt')).toMatchObject({ value: 65969570, source: 'BDI!F38' });
    expect(x.fields.find((c) => c.sheet === 'BDI' && c.key === 'gross_margin_pct')?.value).toBe(0.1959);
  });

  it('reconhece a aba pelo apelido configurado (Conductores para Condutores)', () => {
    const x = extractCostWorkbook(baseWorkbook());
    expect(x.sheets.byAlias).toContainEqual({ official: 'Condutores', actual: 'Conductores' });
    const d = x.technicalData.find((d) => d.sheet === 'Condutores' && d.line === 2 && d.key === 'tons|AAAC 829 Liga 1120');
    expect(d).toMatchObject({ value: 3670, source: 'Conductores!E8', unit: 't' });
  });

  it('registra a aba ausente e segue com as demais', () => {
    const x = extractCostWorkbook(baseWorkbook());
    expect(x.sheets.missing).toEqual(expect.arrayContaining(['HT', 'DT', 'Torres', 'S1']));
    expect(x.findings.filter((o) => o.kind === 'missing_sheet').length).toBe(x.sheets.missing.length);
    expect(x.rows.some((i) => i.sheet === 'RT')).toBe(true);
  });

  it('acusa cliente divergente entre Info&Cond e a pasta e mantém a identificação da pasta', () => {
    const x = extractCostWorkbook(baseWorkbook(), { folder: { client: 'ENGIE', code: '2026-050', category: 'proposal' } });
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'identification_mismatch', sheet: 'Info&Cond', expected: 'ENGIE', found: 'CELEO' }));
    const y = extractCostWorkbook(baseWorkbook(), { folder: { client: 'Celeo', code: '2026-050', category: 'proposal' } });
    expect(y.findings.some((o) => o.kind === 'identification_mismatch')).toBe(false);
  });

  it('lê a matriz de condições da Info&Cond por rótulo, com a célula de cada valor', () => {
    const info: SheetFixture = {
      E6: 'NOMBRE DEL LEILÃO :', U6: 'LEILAO-004-2025', E10: 'CLIENTE :', U10: 'CELEO',
      D49: 'CONDICIONES', P51: 'RESPONSABLE', U51: 'CLIENTE ACEPTA FACTURACIÓN DIRECTA', Z51: 'RIESGO DÓLAR',
      E55: 'INGENIERIA', F57: 'Proyecto básico', Q57: 'CLIENTE',
      E69: 'SUMINISTROS', F71: 'Cables de aluminio', Q71: 'CLIENTE', V71: 'SI', AA71: 'ELECNOR', F77: 'Estructura metálica', Q77: 'CLIENTE', V77: 'SI',
      E85: 'CONSTRUCCIÓN', F93: 'Tendido', Q93: 'ELECNOR',
      E108: 'IMPUESTOS', F110: '¿El cliente prevé la obtención del beneficio REIDI?', AA110: 'SI',
    };
    const x = extractCostWorkbook(baseWorkbook({ 'Info&Cond': info }));
    const c = Object.fromEntries(x.technicalData.filter((d) => d.group === 'conditions').map((d) => [d.key, [d.value, d.source]]));
    expect(c['item 1|group']).toEqual(['engineering', 'Info&Cond!E55']);
    expect(c['item 1|name']).toEqual(['Proyecto básico', 'Info&Cond!F57']);
    expect(c['item 1|responsible']).toEqual(['CLIENTE', 'Info&Cond!Q57']);
    expect(c['item 3|name']).toEqual(['Estructura metálica', 'Info&Cond!F77']);
    expect(c['item 3|group']).toEqual(['supply', 'Info&Cond!E69']);
    expect(c['item 3|direct_billing']).toEqual(['SI', 'Info&Cond!V77']);
    expect(c['item 2|currency_risk']).toEqual(['ELECNOR', 'Info&Cond!AA71']);
    expect(c['item 4|responsible']).toEqual(['ELECNOR', 'Info&Cond!Q93']);
    expect(c['item 5|group'][0]).toBe('taxes');
    expect(c['item 5|answer']).toEqual(['SI', 'Info&Cond!AA110']);
    expect(c['item 5|currency_risk']).toBeUndefined();
    expect(x.findings.some((f) => /Matriz de condições/.test(f.detail))).toBe(false);
  });

  it('sem a matriz de condições, registra a ausência e segue', () => {
    const x = extractCostWorkbook(baseWorkbook());
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'missing_label', sheet: 'Info&Cond', detail: expect.stringContaining('Matriz de condições') }));
    expect(x.technicalData.some((d) => d.group === 'conditions')).toBe(false);
    expect(x.rows.some((i) => i.sheet === 'RT')).toBe(true);
  });

  it('lê o cronograma: atividade com equipe tem meses; sem equipe, não', () => {
    const cr: SheetFixture = {
      K2: 'Escala :', L2: 'Mes', M2: 22, C4: 'L.T. 500 kV teste',
      B10: 'OBRAS CIVILES', C11: 'FUNDACIONES', C12: 'Fundaciones tipo pila',
      C13: 'Excavaciones tipo pila', G13: 'torre', J13: 196, N13: 'BRL/torre',
      A14: 5, C14: 'Equipo de pilas 1', A15: 7, F15: 4, G15: 8, L15: 5, A16: 9, C16: 'Equipo de pilas 2', F17: 5, G17: 7, L17: 3,
      C20: 'Concretado', G20: 'torre', J20: 10, N20: 'BRL/torre', A21: 3, C21: 'Equipo sin plazo',
    };
    const x = extractCostWorkbook(baseWorkbook({ CR1: cr }));
    const [a, b] = x.schedule.filter((c) => c.sheet === 'CR1');
    expect(a).toMatchObject({ section: 'OBRAS CIVILES', group: 'FUNDACIONES', subgroup: 'Fundaciones tipo pila', quantity: 196, crews: 2, startMonth: 4, endMonth: 8 });
    expect(a.source).toMatchObject({ quantity: 'CR1!J13', startMonth: 'CR1!F15', endMonth: 'CR1!G15' });
    expect(b).toMatchObject({ name: 'Concretado', crews: 0, startMonth: null, endMonth: null });
    expect(x.fields.find((c) => c.sheet === 'CR1' && c.key === 'scale')?.value).toBe('Mes');
  });

  it('lê o histograma em quantidade, com o mês identificado pela data da planilha', () => {
    const ht: SheetFixture = {
      D3: 1, E3: 2, F3: 3, D4: 46173, E4: 46203, F4: 46233, D5: 'M1', E5: 'M2', F5: 'M3',
      B6: 'HISTOGRAMA PERSONAL DIRECTO POR FUNCION', A7: 1, B7: 276, C7: 'TOPOGRAFO DE OBRAS III', D7: 0, E7: 5, F7: 15,
      A8: 2, C8: 'SEM USO', D8: 0, E8: 0, F8: 0,
      B20: 'HISTOGRAMA EQUIPOS POR TIPO DE EQUIPO', A21: 1, B21: 66, C21: 'CAMINHONETE', D21: 2, E21: { error: '#N/A' }, F21: 1,
    };
    const x = extractCostWorkbook(baseWorkbook({ HT: ht }));
    const [f, e, t] = x.histogram;
    expect(x.histogram).toHaveLength(3);
    expect(f).toMatchObject({ block: 'direct_staff', code: '276', unit: 'quantity', source: 'HT!D7:F7' });
    expect(f.months.map((m) => [m.number, m.date, m.value])).toEqual([[1, '2026-05-31', 0], [2, '2026-06-30', 5], [3, '2026-07-30', 15]]);
    expect(e.months[1]).toMatchObject({ value: null, error: '#N/A' });
    // Sem o bloco de mão de obra por atividade, o total soma o pessoal direto e o indireto.
    expect(t).toMatchObject({ block: 'total_labor', source: 'HT!D7:F7' });
    expect(t.months.map((m) => m.value)).toEqual([0, 5, 15]);
  });

  it('soma a mão de obra por atividade de H{n} em total por mês e avisa bloco vazio e pessoal indireto zerado', () => {
    const h = (indirect: number): SheetFixture => ({
      D3: 1, E3: 2, D4: 46173, E4: 46203,
      B6: 'HISTOGRAMA PERSONAL DIRECTO POR FUNCION', C7: 'TOPOGRAFO', D7: 2, E7: 3,
      B10: 'HISTOGRAMA PERSONAL INDIRECTO POR FUNCION', C11: 'GERENTE DE OBRAS', D11: indirect, E11: indirect,
      B20: 'HISTOGRAMA MANO DE OBRA POR ACTIVIDAD', C21: 'INDIRECTOS', D21: indirect, E21: indirect, C22: 'OBRAS CIVILES', D22: 10, E22: 40,
    });
    const indirectos: SheetFixture = { F7: 'Cargo', G7: 'Qtd', F11: 'GERENTE DE CONTRATOS', G11: 1, F13: 'GERENTE DE OBRAS II', G13: 1 };
    const x = extractCostWorkbook(baseWorkbook({ HT: h(0), H1: h(1), Indirectos: indirectos }));
    const total = (sheet: string) => x.histogram.find((s) => s.sheet === sheet && s.block === 'total_labor')!;
    expect(total('H1').months.map((m) => m.value)).toEqual([11, 41]);
    expect(total('H1').source).toBe('H1!D21:E22');
    expect(total('HT').months.map((m) => m.value)).toEqual([10, 40]);
    const warnings = x.findings.filter((o) => o.kind === 'warning').map((o) => `${o.sheet}: ${o.detail}`);
    expect(warnings).toContain('HT: Bloco "HISTOGRAMA PERSONAL INDIRECTO" sem quantidades em nenhum mês');
    expect(warnings.some((a) => /^HT: Pessoal indireto sem quantidades em HT, mas a aba Indirectos tem cargos com quantidade \(soma de Indirectos!G8:G13: 2\)/.test(a))).toBe(true);
    expect(warnings.some((a) => a.startsWith('H1: Pessoal indireto'))).toBe(false);
  });

  it('lê a composição das equipes por fluxo', () => {
    const de: SheetFixture = {
      B4: 'id', C4: 1, B5: 'Descripción', D5: 'Equipo de conferencia de perfil', B7: 'Mano de obra',
      C9: 'id', D9: 'cargo', L9: 'qtd',
      C10: 276, D10: 'TOPOGRAFO DE OBRAS III', L10: 1, M10: 1062, O10: 1062,
      C11: 36, D11: 'AUXILIAR DE TOPOGRAFIA', L11: 1, M11: 355.51,
      C12: 4, D12: 'AJUDANTE GERAL', L12: 3, M12: 228.33, O12: { error: '#REF!' },
      L20: 5, B22: 'Equipo y herramienta', C24: 'id', C25: 66, D25: 'CAMINHONETE', L25: 1, M25: 431.8,
      B38: 'Costes fijos', C41: 2, D41: 'E.P.I.', N41: 'EPI', R41: 380, T41: 5, U41: 1900,
      B55: 'id', C55: 2, B56: 'Descripción', D56: 'Equipo de accesos', B58: 'Mano de obra', C61: 91, D61: 'ENCARREGADO', L61: 2,
    };
    const x = extractCostWorkbook(baseWorkbook({ DesEquipos: de }));
    expect(x.crews.map((e) => [e.number, e.people, e.roles, e.items.length])).toEqual([[1, 5, 3, 5], [2, 2, 1, 1]]);
    const c1 = x.crews[0];
    expect(c1.description).toBe('Equipo de conferencia de perfil');
    expect(c1.items.find((i) => i.kind === 'equipment')).toMatchObject({ name: 'CAMINHONETE', quantity: 1, values: { rent_per_day: 431.8 } });
    expect(c1.items.find((i) => i.kind === 'fixed_cost')).toMatchObject({ values: { type: 'EPI', mobilization_total: 1900 } });
    expect(c1.items[2]).toMatchObject({ errors: { salary_total_per_day: '#REF!' }, values: { salary_total_per_day: null } });
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'formula_error', sheet: 'DesEquipos', cell: 'O12' }));
  });
});
