// Extração da planilha vigente, persistência com origem, versionamento e carga inicial.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GetExtractionReview } from '../../../src/modules/cost-extraction/application/get-extraction-review.use-case.js';
import { LoadInitialBase } from '../../../src/modules/cost-extraction/application/load-initial-base.use-case.js';
import { RequestExtraction } from '../../../src/modules/cost-extraction/application/request-extraction.use-case.js';
import { RunExtraction } from '../../../src/modules/cost-extraction/application/run-extraction.use-case.js';
import { EXTRACTION_TASK, type ExtractionPayload } from '../../../src/modules/cost-extraction/application/task-types.js';
import { folderAndScope, type BaseFile } from '../../../src/modules/cost-extraction/domain/initial-load.js';
import { PgInitialLoadRepository } from '../../../src/modules/cost-extraction/infrastructure/pg-initial-load.repository.js';
import { OpportunityQueries } from '../../../src/modules/inventory/application/opportunity-queries.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { SelectCostStudy } from '../../../src/modules/inventory/application/select-cost-study.use-case.js';
import type { Database } from '../../../src/shared/database/database.js';
import { TASK_QUEUE, type TaskQueue } from '../../../src/shared/queue/application/task-queue.port.js';
import { buildWorkbook, datosSheet } from '../../../../packages/spreadsheets/tests/synthetic-workbook.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const REL = '2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm';

function workbook(sale: number | { error: string } = 510000000, client = 'ENGIE') {
  return buildWorkbook({
    'Info&Cond': { E10: 'CLIENTE :', U10: client },
    Datos: datosSheet([[1, 500, 'Medeiros Neto II – João Neiva 2', 101.4356], [2, 500, 'Trecho 2', 172.7696]]),
    RT: {
      C8: 'SUMINISTROS', C24: 'SEÑALIZACIÓN', D24: 1816550, S24: 2611919, C28: 'SERVICIOS', C29: 'INGENIERIA', D29: 2662635, S29: 3753797,
      C42: 'TOTAL EPC', D42: 363101355, S42: sale,
    },
    BDI: { B2: 'Venta contrato', F2: 510000000, B19: 'Margen y beneficio bruto proyecto', E19: 0.1959, F19: 99884570 },
    R1: { C48: 'Longitud de la Línea', D48: 101.4356 },
    R2: { C48: 'Longitud de la Línea', D48: 180.2 },
    Risk1: { D7: 'Situación en propuesta', B30: 'SERVICIOS', C32: 'Caminos de acceso', D32: 'Empeoramiento', G32: 0.0041, H32: 'Alto', I32: 0.75, J32: 545373, L32: 409029 },
    S1: { C7: 'ACTIVIDAD', B126: 'COD', C126: 'LANZAMIENTO DE CABLES', B136: 15, C136: 'LANZAMIENTO DE CONDUCTORES', D136: 'km fase', E136: 304.3, P136: 9087.8, Q136: 2765471, AG136: 3848058 },
  });
}

describe.skipIf(noDatabase)('extração da planilha de custo', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let queue: TaskQueue;
  let request: RequestExtraction;
  let run: RunExtraction;
  let review: GetExtractionReview;
  let inventory: RunInventory;
  let opportunityId: string;
  let fileId: string;
  let rootFolderId: string;
  const file = () => path.join(root, OP, ...REL.split('/'));

  /** Executa a próxima tarefa de extração da fila, como o trabalhador. */
  async function runTask() {
    const t = await queue.claim([EXTRACTION_TASK]);
    expect(t).not.toBeNull();
    try {
      const r = await run.execute(t!.payload as unknown as ExtractionPayload, t!.id);
      await queue.complete(t!.id, r);
      return r;
    } catch (e) {
      await queue.fail(t!, (e as Error).message);
      throw e;
    }
  }

  beforeAll(async () => {
    await resetTestDatabase();
    ({ module, db } = await createTestModule());
    queue = module.get(TASK_QUEUE);
    request = module.get(RequestExtraction);
    run = module.get(RunExtraction);
    review = module.get(GetExtractionReview);
    inventory = module.get(RunInventory);
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-extraction-'));
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), workbook());
    rootFolderId = (await module.get(RegisterRootFolder).execute(root)).rootFolder.id;
    await inventory.execute(rootFolderId);
    opportunityId = (await module.get(OpportunityQueries).list()).find((o) => o.folder === OP)!.id;
    fileId = (await db.query<{ id: string }>('SELECT id FROM file WHERE name LIKE $1', ['Calculo LT%'])).rows[0].id;
  });

  afterAll(async () => {
    await module?.close();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it('exige a planilha vigente indicada antes de extrair', async () => {
    await expect(request.execute(opportunityId, '')).rejects.toThrow(/Indique a planilha vigente/);
  });

  it('carga inicial: grava as ofertas com origem base.json, marca erro de cálculo, ignora fin e é única', async () => {
    const key = `${OP}|calculo lt engie asa branca 2026 050`;
    const base: BaseFile = {
      gerado_em: '2026-11-10T13:00:49.149Z',
      ofertas: [
        { key, arq: 'Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm', caminho: `BRA-2026/${OP}/${REL}`, mtime: '2026-06-15', st: 'OK', ok: true, v: 510000000 },
        { key: '004-2026/Lote 04|lote 4 5 2 cierre', arq: 'Lote 4.xlsm', st: 'Planilha com erro de cálculo (valores incompletos)', ok: false },
      ],
      linhas: [{ key, nome: 'Trecho 1', km: 101.44 }, { key, nome: 'Trecho 2' }],
      histogramas: [{ key, ini: '2026-05' }],
      producao: [{ key, lt: 1, ativ: [], fin: { civ: { i0: 1, v: [1] } }, d0: '2026-05-01' }],
      solos: [{ key: '004-2026/Lote 04|lote 4 5 2 cierre', lt: 2, itens: [] }],
    };
    const load = new LoadInitialBase(new PgInitialLoadRepository(db));
    const r = await load.execute(base);
    expect(r).toMatchObject({ offers: 2, lines: 2, histograms: 1, production: 1, soils: 1, linked: 1, withCalcError: 1, withoutOffer: [] });
    const offers = (await db.query(`SELECT folder, scope, source, status, base_calc_error, file_name, opportunity_id::text FROM extraction WHERE source = 'base_json' ORDER BY id`)).rows;
    expect(offers).toEqual([
      { folder: OP, scope: '', source: 'base_json', status: 'completed', base_calc_error: false, file_name: 'Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm', opportunity_id: opportunityId },
      { folder: '004-2026', scope: 'Lote 04', source: 'base_json', status: 'completed', base_calc_error: true, file_name: 'Lote 4.xlsm', opportunity_id: null },
    ]);
    const production = (await db.query(`SELECT line, data, source FROM initial_load_record WHERE block = 'producao'`)).rows[0];
    expect(production).toMatchObject({ line: 1, source: 'base.json' });
    expect(production.data).not.toHaveProperty('fin');
    expect((await db.query(`SELECT line FROM initial_load_record WHERE block = 'linhas' ORDER BY position`)).rows.map((x) => x.line)).toEqual([1, 2]);
    await expect(load.execute(base)).rejects.toThrow(/já foi feita/);
    expect(folderAndScope('004-2026/Lote 02 (AXIA)|calculo lt axia')).toEqual({ folder: '004-2026', scope: 'Lote 02 (AXIA)' });
  });

  it('extrai a vigente, grava cada valor com a célula de origem e substitui a carga inicial', async () => {
    await module.get(SelectCostStudy).execute(opportunityId, { scope: '', current: { fileId, reidi: 'with_reidi' } });
    expect((await request.execute(opportunityId, '')).created).toBe(true);
    expect((await request.execute(opportunityId, '')).created).toBe(false); // mesma tarefa ativa
    const before = fs.statSync(file());
    const r = await runTask();
    const after = fs.statSync(file());
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);
    expect(r.reused).toBe(false);

    const ext = (await db.query(`SELECT * FROM extraction WHERE id = $1`, [r.extractionId])).rows[0];
    expect(ext).toMatchObject({ status: 'completed', source: 'workbook', scope: '', map_version: '2.1.0', file_name: path.basename(REL) });
    const lines = (await db.query(`SELECT number, length_km, datos_length_km, length_source, source, sheets FROM extraction_line WHERE extraction_id = $1 ORDER BY number`, [r.extractionId])).rows;
    // Extensão oficial: a de R{n}; a de Datos fica para conferência.
    expect(lines.map((l) => [l.number, l.length_km, l.length_source, l.source.lengthKm, l.datos_length_km, l.sheets.R]))
      .toEqual([[1, 101.4356, 'R1', 'R1!D48', 101.4356, 'R1'], [2, 180.2, 'R2', 'R2!D48', 172.7696, 'R2']]);
    const risks = (await db.query(`SELECT category, name, rating, extra_cost, source FROM extraction_risk WHERE extraction_id = $1`, [r.extractionId])).rows;
    expect(risks).toEqual([{ category: 'SERVICIOS', name: 'Caminos de acceso', rating: 'Alto', extra_cost: 409029, source: expect.objectContaining({ extra_cost: 'Risk1!L32' }) }]);
    const total = (await db.query(`SELECT net_cost, sale, source FROM extraction_cost_group WHERE extraction_id = $1 AND kind = 'total'`, [r.extractionId])).rows[0];
    expect(total).toMatchObject({ net_cost: 363101355, sale: 510000000 });
    expect(total.source).toMatchObject({ net_cost: 'RT!D42', sale: 'RT!S42' });
    const stringing = (await db.query(`SELECT unit, quantity, total_cost, sale, group_name, source FROM extraction_activity WHERE extraction_id = $1 AND name = 'LANZAMIENTO DE CONDUCTORES'`, [r.extractionId])).rows[0];
    expect(stringing).toMatchObject({ unit: 'km fase', quantity: 304.3, total_cost: 2765471, sale: 3848058, group_name: 'LANZAMIENTO DE CABLES' });
    expect(stringing.source.sale).toBe('S1!AG136');
    const margin = (await db.query(`SELECT number_value, source FROM extraction_financial WHERE extraction_id = $1 AND key = 'gross_margin_pct'`, [r.extractionId])).rows[0];
    expect(margin).toEqual({ number_value: 0.1959, source: 'BDI!E19' });

    // A carga inicial da mesma oportunidade deixa de valer.
    expect((await db.query(`SELECT status, superseded_by::text FROM extraction WHERE source = 'base_json' AND folder = $1`, [OP])).rows[0])
      .toEqual({ status: 'superseded', superseded_by: r.extractionId });
    expect((await db.query(`SELECT status FROM extraction WHERE source = 'base_json' AND folder = '004-2026'`)).rows[0].status).toBe('completed');

    // Conferência: linhas, abas, extensão divergente, recálculo.
    const c = await review.execute(opportunityId, '');
    expect(c.extraction).toMatchObject({ status: 'completed', isCurrent: true });
    const summary = c.extraction!.summary!;
    expect(summary.lines).toHaveLength(2);
    expect(summary.totalLengthKm).toBeCloseTo(281.6356, 4);
    expect(summary.risks).toBe(1);
    expect(summary.length.mismatches).toEqual([expect.objectContaining({ sheet: 'R2', cell: 'D48' })]);
    expect(summary.identification.status).toBe('matches');
    expect(summary.recalculation.message).toMatch(/Não é possível confirmar/);
    expect(summary.sheets.missing).toEqual(expect.arrayContaining(['HT', 'K']));
    expect(c.initialLoad).toEqual([expect.objectContaining({ status: 'superseded' })]);
  });

  it('não refaz a mesma versão; uma versão nova do arquivo gera outra extração e mantém o histórico', async () => {
    await request.execute(opportunityId, '');
    expect((await runTask()).reused).toBe(true);
    // Nova versão: erro de fórmula na venda total e outro cliente em Info&Cond.
    fs.writeFileSync(file(), workbook({ error: '#REF!' }, 'CELEO'));
    const t = new Date(Date.now() + 60_000);
    fs.utimesSync(file(), t, t);
    await inventory.execute(rootFolderId);
    await request.execute(opportunityId, '');
    const r = await runTask();
    expect(r.reused).toBe(false);
    expect((await db.query(`SELECT count(*)::int AS n FROM extraction WHERE source = 'workbook' AND status = 'completed'`)).rows[0].n).toBe(2);
    expect((await db.query(`SELECT sale, errors FROM extraction_cost_group WHERE extraction_id = $1 AND kind = 'total'`, [r.extractionId])).rows[0])
      .toEqual({ sale: null, errors: { sale: '#REF!' } });
    const c = await review.execute(opportunityId, '');
    expect(c.extraction!.id).toBe(r.extractionId);
    expect(c.extraction!.summary!.formulaErrors).toMatchObject({ total: 1, bySheet: { RT: 1 }, byType: { '#REF!': 1 } });
    expect(c.extraction!.summary!.identification.status).toBe('mismatch');
    expect(c.findings[0]).toMatchObject({ kind: 'identification_mismatch', found: 'CELEO' });
    expect(c.history).toHaveLength(2);
    // Forçar refaz a mesma versão; a anterior fica como substituída.
    await request.execute(opportunityId, '', true);
    const f = await runTask();
    expect(f.reused).toBe(false);
    expect((await db.query(`SELECT status, superseded_by::text FROM extraction WHERE id = $1`, [r.extractionId])).rows[0]).toEqual({ status: 'superseded', superseded_by: f.extractionId });
  });

  it('falha de leitura fica registrada na extração e na tarefa', async () => {
    fs.writeFileSync(file(), 'não é planilha');
    const t = new Date(Date.now() + 120_000);
    fs.utimesSync(file(), t, t);
    await request.execute(opportunityId, '');
    await expect(runTask()).rejects.toThrow(/não é uma planilha/);
    const last = (await db.query(`SELECT status, error FROM extraction WHERE source = 'workbook' ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(last.status).toBe('failed');
    expect(last.error).toMatch(/não é uma planilha/);
  });
});
