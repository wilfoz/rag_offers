// Valores de controle das três planilhas-piloto (docs/mapeamento-calculo-lt.md, seção 5) — tarefas 6.1 e 6.3.
// As planilhas ficam na cópia local das propostas (data/propostas, fora do git) ou na pasta de PILOT_PROPOSALS_DIR;
// sem elas, os testes são pulados.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractCostWorkbook } from '../src/extraction/extract-cost-workbook';
import type { WorkbookExtraction } from '../src/extraction/model';

const ROOT = process.env.PILOT_PROPOSALS_DIR ?? path.resolve(__dirname, '..', '..', '..', 'data', 'propostas', 'BRA-2026');

const PILOTS = {
  engie: '2026-050 - LT - ENGIE - Asa Branca/2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm',
  // Vigente indicada pelo orçamentista em 28/11/2026: a cópia da pasta do envio final.
  celeo: '004-2026/4 - Estudo de Custo/Lote 04/2 - Estudo de Custo/2.1 - Planilha Custo/cierre enviado a celeo 29.10.2026 FINAL/Lote 4   (V08d 29.10.2026) - 5+2 (opción final) - CIERRE.xlsm',
  axia: '004-2026/4 - Estudo de Custo/Lote 02 (AXIA)/2 - Estudo de Custo/Escala 6 x 1/Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm',
} as const;

/** Valores de controle das planilhas-piloto (arredondados): ficam num arquivo local, fora do git, porque são valores reais
 *  das ofertas (data/pilot-control-values.json, ou PILOT_CONTROL_FILE). Sem o arquivo, os testes de controle são pulados.
 *  A extensão é a de R{n} (decisão de 28/11/2026); os índices por km de RT seguem os da planilha. */
interface Control { lines: number; kv: number[]; km: number; towers: number; weight: number; cost: number; sale: number; costPerKm: number; salePerKm: number; margin: number; bdi: number; erection: number; stringing: number; contractSale?: number }
const CONTROL_FILE = process.env.PILOT_CONTROL_FILE ?? path.resolve(__dirname, '..', '..', '..', 'data', 'pilot-control-values.json');
const CONTROL: Partial<Record<keyof typeof PILOTS, Control>> = fs.existsSync(CONTROL_FILE) ? JSON.parse(fs.readFileSync(CONTROL_FILE, 'utf8')) : {};
if (!fs.existsSync(CONTROL_FILE)) console.warn(`⚠ valores de controle não encontrados em ${CONTROL_FILE}: testes de controle pulados.`);

const pilotPath = (k: keyof typeof PILOTS) => path.join(ROOT, PILOTS[k]);
const exists = (k: keyof typeof PILOTS) => fs.existsSync(pilotPath(k)) && !!CONTROL[k];
if (!exists('engie')) console.warn(`⚠ planilhas-piloto não encontradas em ${ROOT}: testes de controle pulados.`);

const near = (v: unknown, target: number, tol: number) => { expect(typeof v).toBe('number'); expect(Math.abs((v as number) - target)).toBeLessThanOrEqual(tol); };
const field = (x: WorkbookExtraction, sheet: string, key: string, line: number | null = null) => x.fields.find((c) => c.sheet === sheet && c.key === key && c.line === line);
const sum = (x: WorkbookExtraction, sheet: string, key: string) => x.technicalData.filter((d) => d.sheet === sheet && d.key === key).reduce((s, d) => s + (d.value as number), 0);

describe.each(Object.keys(PILOTS) as (keyof typeof PILOTS)[])('planilha-piloto %s', (k) => {
  it.skipIf(!exists(k))('confere com os valores de controle e não altera o original', () => {
    const file = pilotPath(k);
    const before = fs.statSync(file);
    const x = extractCostWorkbook(file);
    const after = fs.statSync(file);
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);

    const c = CONTROL[k]!;
    expect(x.lines).toHaveLength(c.lines);
    expect([...new Set(x.lines.map((l) => l.voltageKv))]).toEqual(c.kv);
    const km = x.lines.reduce((s, l) => s + (l.lengthKm ?? 0), 0);
    near(km, c.km, 0.1);
    expect(sum(x, 'Torres', 'total')).toBe(c.towers);
    near(sum(x, 'Torres', 'total_weight_t'), c.weight, 1);

    const total = x.rows.find((i) => i.sheet === 'RT' && i.kind === 'total')!;
    expect(total.source).toMatchObject({ net_cost: 'RT!D42', sale: 'RT!S42' });
    near(total.values.net_cost, c.cost, 0.05e6);
    near(total.values.sale, c.sale, 0.05e6);
    // Custo e venda por km: RT, linha TOTAL (incl. IMPUESTOS), colunas G e H.
    near(field(x, 'RT', 'total_cost_per_km')?.value, c.costPerKm, 0.005e6);
    near(field(x, 'RT', 'total_sale_per_km')?.value, c.salePerKm, 0.005e6);

    near(field(x, 'BDI', 'gross_margin_pct')?.value, c.margin, 0.0005);
    near(field(x, 'BDI', 'final_bdi_pct')?.value, c.bdi, 0.0005);
    near(field(x, 'R1', 'erection_per_t', 1)?.value, c.erection, 1);
    near(field(x, 'R1', 'stringing_per_km', 1)?.value, c.stringing, 1e3);

    // As abas oficiais previstas para as linhas existentes estão todas lá.
    expect(x.sheets.missing).toEqual([]);
    expect(x.sheets.byAlias.map((a) => a.actual)).toEqual(['Conductores', 'Travesias']);
    // Sem conversão para horas: o histograma está em quantidade.
    expect(new Set(x.histogram.map((h) => h.unit))).toEqual(new Set(['quantity']));
    expect(x.histogram.some((h) => h.sheet === 'HT' && h.block === 'equipment')).toBe(true);
    // Venda por atividade (bloco normalizado de S{n}).
    const stringing = x.rows.find((i) => i.sheet === 'S1' && i.name === 'LANZAMIENTO DE CONDUCTORES')!;
    expect(stringing.values).toMatchObject({ unit: 'km fase' });
    expect(stringing.values.sale).toBeGreaterThan(stringing.values.total_cost as number);
    expect(x.crews.length).toBeGreaterThan(100);
    // Riscos de cada linha e total de mão de obra por mês de cada H{n}.
    for (const l of x.lines) {
      expect(x.rows.some((i) => i.table === 'risks' && i.line === l.number)).toBe(true);
      const h = x.histogram.filter((s) => s.sheet === `H${l.number}`);
      // H{n} sem quantidades (linha 2 da Axia) não tem total; as demais têm.
      if (h.length) expect(h.some((s) => s.block === 'total_labor')).toBe(true);
    }
    // Matriz de condições da Info&Cond: 23 itens em seis grupos, cada um com o responsável ou a resposta.
    const cond = x.technicalData.filter((d) => d.group === 'conditions');
    expect(cond.filter((d) => d.key.endsWith('|name'))).toHaveLength(23);
    expect(new Set(cond.filter((d) => d.key.endsWith('|group')).map((d) => d.value))).toEqual(new Set(['engineering', 'supply', 'construction', 'environment', 'easements', 'taxes']));
    expect(x.findings.some((f) => /Matriz de condições/.test(f.detail))).toBe(false);
  }, 60000);
});

describe('casos das planilhas-piloto', () => {
  it.skipIf(!exists('engie'))('Engie: CR1 "Excavaciones tipo pila" com 196 torres, meses 4 a 8; equipe 1 com 5 pessoas em 3 cargos', () => {
    const x = extractCostWorkbook(pilotPath('engie'));
    expect(x.schedule.find((a) => a.sheet === 'CR1' && a.name === 'Excavaciones tipo pila')).toMatchObject({ quantity: 196, startMonth: 4, endMonth: 8 });
    const c1 = x.crews.find((e) => e.number === 1)!;
    expect([c1.people, c1.roles]).toEqual([5, 3]);
    expect(c1.items.some((i) => i.kind === 'equipment')).toBe(true);
    // Margem-alvo da aba K (resumo) e venda do contrato de BDI.
    expect(field(x, 'K', 'target_margin')?.source).toBe('K!O45');
    expect(field(x, 'BDI', 'contract_sale')?.value).toBe(CONTROL.engie!.contractSale);
    // Estrutura metálica fornecida pelo cliente (Info&Cond!Q77), com faturamento direto aceito.
    const cond = Object.fromEntries(x.technicalData.filter((d) => d.group === 'conditions').map((d) => [d.key, d]));
    const steel = Object.keys(cond).find((k) => k.endsWith('|name') && cond[k].value === 'Estructura metálica')!.split('|')[0];
    expect([cond[`${steel}|group`].value, cond[`${steel}|responsible`].value, cond[`${steel}|responsible`].source, cond[`${steel}|direct_billing`].value])
      .toEqual(['supply', 'CLIENTE', 'Info&Cond!Q77', 'SI']);
  }, 60000);

  it.skipIf(!exists('axia'))('Axia: aba K com linhas deslocadas lida pelo rótulo, com a diferença registrada', () => {
    const x = extractCostWorkbook(pilotPath('axia'));
    expect(field(x, 'K', 'sale_coefficient_direct_billing')?.source).toBe('K!O58');
    expect(x.findings).toContainEqual(expect.objectContaining({ kind: 'position_mismatch', sheet: 'K', expected: 'C57', found: 'C58' }));
    // Extensão de R1 (61,6 km) no lugar da de Datos (57,6 km), com a divergência registrada.
    expect(x.lines[0]).toMatchObject({ lengthSource: 'R1' });
    expect(x.lines[0].datosLengthKm).toBeCloseTo(57.583, 3);
    expect(x.lines[0].lengthKm).toBeCloseTo(61.583, 3);
    // Pessoal indireto zerado em HT, com pessoal na aba Indirectos: provável erro da planilha.
    expect(x.findings.some((o) => o.kind === 'warning' && o.sheet === 'HT' && /Indirectos/.test(o.detail))).toBe(true);
  }, 60000);
});
