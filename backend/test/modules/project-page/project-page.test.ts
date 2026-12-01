import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ClimateHistory } from '../../../src/modules/climate/application/climate-history.use-case.js';
import { CLIMATE_PROVIDER, CLIMATE_SETTINGS, type ClimateProvider } from '../../../src/modules/climate/application/ports.js';
import { AnalyzeFile } from '../../../src/modules/documents/application/analyze-file.use-case.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { MODEL_GATEWAY } from '../../../src/modules/model-gateway/application/ports.js';
import { FillProjectFields } from '../../../src/modules/project-page/application/fill-project-fields.use-case.js';
import { ProjectPageQueries } from '../../../src/modules/project-page/application/project-page.queries.js';
import { InvalidInputError } from '../../../src/shared/errors/application-errors.js';
import type { Database } from '../../../src/shared/database/database.js';
import { buildKmz, buildPdf, fakeGateway } from '../../support/documents.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-088 - LT - CLIENTEY - Teste Projeto';
const BARE = '2026-089 - LT - CLIENTEZ - Sem Traçado';
const CLIENT = '1 - Documentos do Cliente';

const kml = (name: string, coords: string) => `<kml><Document><name>${name}</name><Placemark><name>${name}</name><LineString><coordinates>${coords}</coordinates></LineString></Placemark></Document></kml>`;

/** Trechos numerados do pedido: "[n] local\nconteúdo". */
function passagesOf(prompt: string): { n: number; text: string }[] {
  return [...prompt.matchAll(/\[(\d+)\] [^\n]*\n([\s\S]*?)(?=\n\n\[\d+\] |$)/g)].map((m) => ({ n: Number(m[1]), text: m[2] }));
}

/** Modelo roteirizado: acha o prazo com citação certa; o pagamento com citação inventada; o resto não encontra. */
const gateway = fakeGateway(() => ({ found: false, answer: '', citations: [] }), {
  extract_project_field: ({ prompt }) => {
    const passages = passagesOf(prompt);
    if (/prazo de execução/.test(prompt.split('\n')[0])) {
      const p = passages.find((x) => /18 \(dezoito\) meses/.test(x.text));
      return p ? { found: true, value: '18 meses a partir da ordem de serviço', citations: [{ passage: p.n, quote: 'O prazo de execução das obras é de 18 (dezoito) meses' }] } : { found: false, value: '', citations: [] };
    }
    if (/condições de pagamento/.test(prompt.split('\n')[0])) return { found: true, value: 'Pagamento em 10 dias', citations: [{ passage: 1, quote: 'pagamento em 10 dias corridos' }] };
    return { found: false, value: '', citations: [] };
  },
});

/** Clima falso: 5 anos de dados diários; chuva forte de novembro a janeiro, rajadas de agosto a outubro. */
const calls = { daily: 0, geocode: 0, fail: false };
const climate: ClimateProvider = {
  info: { name: 'open-meteo', label: 'Open-Meteo · API de histórico', historyUrl: 'https://archive-api.open-meteo.com/v1/archive' },
  async daily(point: [number, number], start: string, end: string) {
    calls.daily++;
    if (calls.fail) throw new Error('timeout');
    const time: string[] = [], rain: number[] = [], gust: number[] = [];
    for (let d = new Date(`${start}T00:00:00Z`); d <= new Date(`${end}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
      const m = d.getUTCMonth() + 1;
      time.push(d.toISOString().slice(0, 10));
      rain.push([11, 12, 1].includes(m) ? 7 : 1);
      gust.push([8, 9, 10].includes(m) && d.getUTCDate() === 15 ? 20 + m : 10);
    }
    return { grid: { latitude: point[1] + 0.05, longitude: point[0] - 0.03, elevation: 300 }, daily: { time, precipitationMm: rain, gustMs: gust } };
  },
  async geocode() { calls.geocode++; return null; },
};

describe.skipIf(noDatabase)('página do projeto e histórico climático', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let opportunityId: string;
  let bareId: string;
  let page: ProjectPageQueries;
  let fill: FillProjectFields;
  let history: ClimateHistory;

  beforeAll(async () => {
    await resetTestDatabase();
    ({ module, db } = await createTestModule({}, (b) => b.overrideProvider(MODEL_GATEWAY).useValue(gateway)
      .overrideProvider(CLIMATE_PROVIDER).useValue(climate).overrideProvider(CLIMATE_SETTINGS).useValue({ years: 5, dailyLimit: 50 })));
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-project-'));
    writeFile(root, `${OP}/${CLIENT}/01 - 10.03.2026/RFP Linha de Transmissão.pdf`, buildPdf([
      ['O prazo de execução das obras é de 18 (dezoito) meses a partir da ordem de serviço.', 'O pagamento será feito em 30 dias após a medição mensal.'],
    ]));
    writeFile(root, `${OP}/${CLIENT}/02 - 20.04.2026/Anexo Seguros.pdf`, buildPdf([['A contratada manterá seguro de responsabilidade civil durante a obra.']]));
    writeFile(root, `${OP}/2 - Estudo de Custo/2.2 - Projetos e Croquis/LT 500 kV Teste.kmz`, buildKmz(kml('Structure Centerline Tour', '-40,-19 -40,-18')));
    writeFile(root, `${OP}/2 - Estudo de Custo/ACESSOS/Acessos LT.kmz`, buildKmz(kml('Linha 1', '-41,-19 -41,-18.5')));
    writeFile(root, `${OP}/2 - Estudo de Custo/Calculo LT-CLIENTEY R0.xlsx`, 'planilha');
    writeFile(root, `${BARE}/${CLIENT}/01 - 10.03.2026/Carta convite.pdf`, buildPdf([['Convidamos a empresa a apresentar proposta.']]));
    const folder = await module.get(RegisterRootFolder).execute(root);
    await module.get(RunInventory).execute(folder.rootFolder.id);
    opportunityId = String((await db.query('SELECT id FROM opportunity WHERE folder = $1', [OP])).rows[0].id);
    bareId = String((await db.query('SELECT id FROM opportunity WHERE folder = $1', [BARE])).rows[0].id);
    const analyze = module.get(AnalyzeFile);
    for (const f of (await db.query<{ id: string }>('SELECT id FROM file WHERE opportunity_id = $1 ORDER BY id', [opportunityId])).rows) await analyze.execute(f.id);

    // Planilha vigente extraída: uma linha, torres, matriz de condições, Precip, cronograma e início do cronograma.
    const costFile = (await db.query(`SELECT id FROM file WHERE name LIKE 'Calculo LT%'`)).rows[0].id;
    await db.query(`INSERT INTO cost_study_selection (opportunity_id, scope, file_id, role) VALUES ($1, '', $2, 'current')`, [opportunityId, costFile]);
    const ex = (await db.query(`INSERT INTO extraction (source, opportunity_id, folder, file_id, file_name, status, finished_at) VALUES ('workbook', $1, $2, $3, 'Calculo LT-CLIENTEY R0.xlsx', 'completed', now()) RETURNING id`, [opportunityId, OP, costFile])).rows[0].id;
    await db.query(`INSERT INTO extraction_line (extraction_id, number, voltage_kv, name, length_km, states, source) VALUES ($1, 1, 500, 'LT 500 kV Teste', 111.2, '[{"state":"ES","share":1},{"state":"PI","share":0}]',
      '{"voltage_kv":"Datos!C6","lengthKm":"R1!D48","state_1":"Datos!J6","state_2":"Datos!M6"}')`, [ex]);
    await db.query(`INSERT INTO extraction_indicator (extraction_id, category, sheet, line, group_name, key, number_value, source) VALUES ($1, 'summary', 'R1', 1, 'fields', 'circuits', 2, 'R1!D50')`, [ex]);
    await db.query(`INSERT INTO extraction_indicator (extraction_id, category, sheet, line, group_name, key, text_value, source) VALUES ($1, 'identification', 'Info&Cond', NULL, 'fields', 'schedule_start_date', '2026-05-31', 'Info&Cond!U16')`, [ex]);
    const td = (sheet: string, line: number | null, group: string, key: string, v: string | number, source: string) => db.query(
      `INSERT INTO extraction_technical_datum (extraction_id, sheet, line, group_name, key, ${typeof v === 'number' ? 'number_value' : 'text_value'}, source) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ex, sheet, line, group, key, v, source]);
    await td('Torres', 1, 'towers', 'total', 240, 'Torres!J7');
    await td('Torres', 1, 'towers', 'guyed', 200, 'Torres!F7');
    await td('Torres', 1, 'towers', 'self_supporting', 40, 'Torres!G7');
    await td('Torres', 1, 'towers', 'total_weight_t', 2400.5, 'Torres!O7');
    for (const [n, group, name, resp, row] of [[1, 'engineering', 'Proyecto básico', 'CLIENTE', 57], [2, 'supply', 'Estructura metálica', 'CLIENTE', 77], [3, 'construction', 'Tendido', 'ELECNOR', 93]] as const) {
      await td('Info&Cond', null, 'conditions', `item ${n}|group`, group, 'Info&Cond!E55');
      await td('Info&Cond', null, 'conditions', `item ${n}|name`, name, `Info&Cond!F${row}`);
      await td('Info&Cond', null, 'conditions', `item ${n}|responsible`, resp, `Info&Cond!Q${row}`);
    }
    await td('Info&Cond', null, 'conditions', 'item 2|direct_billing', 'SI', 'Info&Cond!V77');
    await td('Precip', 1, 'rainfall', 'Enero', 'Lluvia moderada (100 mm - 150 mm)', 'Precip!D7');
    await td('Precip', 1, 'rainfall', 'Junio', 'Seca (< 50 mm)', 'Precip!D12');
    for (const [section, start, end, row] of [['OBRAS CIVILES', 4, 9, 57], ['TENDIDO DE CABLES', 3, 6, 90]] as const) {
      await db.query(`INSERT INTO extraction_schedule (extraction_id, line, sheet, sort_order, section, group_name, subgroup, name, unit, quantity, crews, start_month, end_month, source)
        VALUES ($1, 1, 'CR1', $5, $2, '', '', $2, 'un', 1, 1, $3, $4, $6)`, [ex, section, start, end, row, JSON.stringify({ startMonth: `CR1!F${row}`, endMonth: `CR1!G${row}` })]);
    }
    page = module.get(ProjectPageQueries);
    fill = module.get(FillProjectFields);
    history = module.get(ClimateHistory);
  }, 120_000);

  afterAll(async () => { await module?.close(); });

  it('campos da planilha com a célula; campos dos documentos pendentes até o preenchimento', async () => {
    const p = await page.get(opportunityId, '');
    const f = (k: string) => p.fields.find((x) => x.key === k)!;
    expect(f('voltage')).toMatchObject({ status: 'filled', value: '500 kV', source: { kind: 'workbook', sheet: 'Datos', cell: 'C6', revision: 'R0 · vigente' } });
    expect(f('length')).toMatchObject({ value: '111,2 km', source: { kind: 'workbook', sheet: 'R1', cell: 'D48' } });
    expect(f('states')).toMatchObject({ value: 'ES', source: { sheet: 'Datos', cell: 'J6' } });
    expect(f('structures')).toMatchObject({ value: '240 torres: 200 estaiadas e 40 autoportantes', source: { kind: 'calculated' } });
    expect(f('rfp_received')).toMatchObject({ value: '10/03/2026', source: { kind: 'document' } });
    expect(f('client')).toMatchObject({ value: 'CLIENTEY', source: { kind: 'document', location: 'nome da pasta da oportunidade' } });
    expect(f('execution_term')).toMatchObject({ status: 'pending', reason: expect.stringContaining('Preencher pelos documentos') });
    // Isolador ausente: pendente, com o motivo.
    expect(f('insulators')).toMatchObject({ status: 'pending', reason: 'tipo de isolador não encontrado na aba Cadenas' });
    // Escopo pela matriz da Info&Cond: estruturas fornecidas pelo cliente; projeto básico do cliente fica excluído.
    const scope = p.fields.filter((x) => x.section === 'scope' && x.status === 'filled').map((x) => [x.label, x.column, x.value]);
    expect(scope).toEqual([['Proyecto básico', 'excluded', 'Cliente'], ['Estructura metálica', 'client_supply', 'Cliente · faturamento direto: SI'], ['Tendido', 'contractor', 'Contratada']]);
    expect(p.sections.find((s) => s.id === 'commercial')).toEqual({ id: 'commercial', fields: 8, pending: 8 });
    expect(p.pendingList.map((x) => x.key)).toContain('price_base_date');
    expect(p.offerControl).toMatchObject({ noRecord: true, current: null });
  });

  it('preenchimento pelos documentos: valor com o trecho citado; citação inventada é descartada', async () => {
    const r = await fill.request(opportunityId, '');
    expect(r.created).toBe(true);
    expect((await fill.request(opportunityId, '')).created).toBe(false);
    await db.query(`UPDATE task SET status = 'completed' WHERE id = $1`, [r.taskId]);
    const out = await fill.execute(r.runId!);
    expect(out).toMatchObject({ found: 1, rejected: 1 });
    const p = await page.get(opportunityId, '');
    const f = (k: string) => p.fields.find((x) => x.key === k)!;
    expect(f('execution_term')).toMatchObject({
      status: 'filled', value: '18 meses a partir da ordem de serviço',
      source: { kind: 'document', location: 'página 1', delivery: 'remessa 10/03/2026', excerpt: 'O prazo de execução das obras é de 18 (dezoito) meses' },
    });
    expect(f('payment')).toMatchObject({ status: 'pending', reason: 'citação do modelo não conferiu com o trecho: valor descartado' });
    expect(f('milestones')).toMatchObject({ status: 'pending', reason: 'não encontrado nos documentos do cliente' });
    expect(p.fieldRun).toMatchObject({ status: 'completed', found: 1, rejected: 1, fields: 12 });
  });

  it('clima: traçado sugerido aguarda confirmação; acessos ficam fora da sugestão', async () => {
    const v = await history.view(opportunityId, '');
    expect(v.candidates.map((c) => [c.name, c.suggested]).sort()).toEqual([['Acessos LT.kmz', false], ['LT 500 kV Teste.kmz', true]]);
    expect(v.pending).toBe('traçados sugeridos aguardando confirmação');
    await expect(history.refresh(opportunityId, '')).rejects.toBeInstanceOf(InvalidInputError);
  });

  it('consulta: chuva e rajada por mês, meses críticos, distância ao eixo, comparação com a Precip e comentário', async () => {
    const lt = (await history.view(opportunityId, '')).candidates.find((c) => c.suggested)!;
    await history.setRoutes(opportunityId, '', [lt.documentId]);
    const v = await history.refresh(opportunityId, '');
    expect(calls.daily).toBe(1);
    const p = v.points[0];
    expect(p).toMatchObject({ origin: 'route', latitude: -18.5, longitude: -40, error: null });
    expect(p.distanceKm).toBeCloseTo(3.2, 0);
    expect(p.history!.monthly[0]).toMatchObject({ month: 1, rainMm: 217 });
    expect(p.critical).toEqual({ rain: [1, 11, 12], gust: [8, 9, 10] });
    expect(p.comparison[0].lines).toEqual([expect.objectContaining({ line: 1, source: 'Precip!D7', differs: true })]);
    expect(p.comparison[5].lines).toEqual([expect.objectContaining({ differs: false })]);
    expect(p.comment!.coincidences).toEqual([
      { kind: 'rain', phase: 'civil', months: [1, 11, 12] },
      { kind: 'gust', phase: 'stringing', months: [8, 9, 10] },
    ]);
    expect(v.pending).toBeNull();
    expect(v.period).toEqual({ start: `${new Date().getUTCFullYear() - 5}-01-01`, end: `${new Date().getUTCFullYear() - 1}-12-31` });
  });

  it('dado gravado é reaproveitado; API indisponível mantém o último dado e informa a data da tentativa', async () => {
    await history.refresh(opportunityId, '');
    expect(calls.daily).toBe(1);
    // Período novo (histórico gravado não serve) e a API fora do ar.
    await db.query(`UPDATE climate_history SET start_date = '2000-01-01'`);
    calls.fail = true;
    const v = await history.refresh(opportunityId, '');
    calls.fail = false;
    expect(calls.daily).toBe(2);
    expect(v.points[0]).toMatchObject({ error: 'API de clima indisponível: timeout' });
    expect(v.points[0].history).not.toBeNull();
    expect(v.points[0].attemptedAt).toBeTruthy();
  });

  it('limite diário de chamadas: a consulta é recusada com aviso', async () => {
    await db.query(`UPDATE climate_api_call SET calls = 50`);
    const v = await history.refresh(opportunityId, '');
    expect(calls.daily).toBe(2);
    expect(v.points[0].error).toBe('limite diário de 50 chamadas à API de clima atingido');
    await db.query(`UPDATE climate_api_call SET calls = 0`);
  });

  it('sem traçado nem municípios: seção pendente; oportunidade não analisada pode iniciar a análise', async () => {
    const v = await history.view(bareId, '');
    expect(v.pending).toBe('sem traçado KMZ nem municípios identificados nos documentos');
    await expect(history.refresh(bareId, '')).rejects.toBeInstanceOf(InvalidInputError);
    // Análise já na fila desde o inventário: não duplica. Sem tarefa ativa, põe o arquivo pendente na fila.
    expect(await page.startAnalysis(bareId)).toEqual({ pending: 1, queued: 0 });
    await db.query(`UPDATE task SET status = 'completed' WHERE type = 'analyze_file' AND status = 'pending'`);
    const r = await page.startAnalysis(bareId);
    expect(r).toEqual({ pending: 1, queued: 1 });
    expect((await page.startAnalysis(bareId)).queued).toBe(0);
  });
});
