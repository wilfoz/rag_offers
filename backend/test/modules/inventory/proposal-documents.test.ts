// Documentos da proposta e planilha-modelo (add-proposal-documents), com banco.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalyzeFile } from '../../../src/modules/documents/application/analyze-file.use-case.js';
import { CostTemplates } from '../../../src/modules/inventory/application/cost-templates.use-case.js';
import { OpportunityQueries } from '../../../src/modules/inventory/application/opportunity-queries.js';
import { FILE_HASHER, PROPOSAL_DOCUMENT_REPOSITORY } from '../../../src/modules/inventory/application/ports.js';
import { ProposalDocuments, type AttachResult } from '../../../src/modules/inventory/application/proposal-documents.use-case.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { SelectCostStudy } from '../../../src/modules/inventory/application/select-cost-study.use-case.js';
import { MODEL_GATEWAY } from '../../../src/modules/model-gateway/application/ports.js';
import type { Database } from '../../../src/shared/database/database.js';
import { MIGRATIONS_DIR } from '../../../src/shared/database/migrate.js';
import { UNIT_OF_WORK } from '../../../src/shared/application/unit-of-work.port.js';
import { ConflictError, InvalidInputError, NotFoundError } from '../../../src/shared/errors/application-errors.js';
import { TASK_QUEUE } from '../../../src/shared/queue/application/task-queue.port.js';
import { buildPdf, fakeGateway } from '../../support/documents.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const OTHER = '004-2026';
const CLIENT = '1- Documentos do Cliente/01 - 25.03.2026';
const DELIVERED = '5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf';
const DRAFT = '4 - Documentos da Proposta/PT.pdf';

const pt = buildPdf([['PROPOSTA TECNICA', 'Escopo de montagem de torres e lancamento de cabos da LT Asa Branca.']]);
const tr = buildPdf([['TERMO DE REFERENCIA', 'Fornecimento e montagem da linha de transmissao do lote.']]);

describe.skipIf(noDatabase)('documentos da proposta', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let templates: string;
  let docs: ProposalDocuments;
  let opportunities: OpportunityQueries;
  let inventory: RunInventory;
  let analyze: AnalyzeFile;
  let rootFolderId: string;
  let opId: string;
  let otherId: string;
  const gateway = fakeGateway(() => ({ found: false, answer: '', citations: [] }));
  const t0 = new Date('2026-05-01T12:00:00Z');
  const originals = new Map<string, { size: number; mtime: number; hash: string }>();

  const fileId = async (opportunity: string, p: string) =>
    String((await db.query('SELECT id FROM file WHERE opportunity_id = $1 AND path = $2', [opportunity, p])).rows[0].id);
  const byPath = (results: AttachResult[], p: string) => results.find((r) => r.path === p)!;
  const snapshot = (dir: string) => {
    const out = new Map<string, { size: number; mtime: number; hash: string }>();
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else out.set(full, { size: fs.statSync(full).size, mtime: fs.statSync(full).mtimeMs, hash: createHash('sha256').update(fs.readFileSync(full)).digest('hex') });
      }
    };
    walk(dir);
    return out;
  };

  beforeAll(async () => {
    await resetTestDatabase();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-proposal-docs-'));
    templates = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-templates-'));
    ({ module, db } = await createTestModule({ TEMPLATES_DIR: templates }, (b) => b.overrideProvider(MODEL_GATEWAY).useValue(gateway)));
    docs = module.get(ProposalDocuments);
    opportunities = module.get(OpportunityQueries);
    inventory = module.get(RunInventory);
    analyze = module.get(AnalyzeFile);

    writeFile(root, `${OP}/${DELIVERED}`, pt, t0);
    writeFile(root, `${OP}/${DRAFT}`, pt, t0);
    writeFile(root, `${OP}/${CLIENT}/ET.pdf`, buildPdf([['ESPECIFICACAO TECNICA', 'Cabos condutores e para-raios.']]), t0);
    writeFile(root, `${OP}/${CLIENT}/Memorial.pdf`, buildPdf([['MEMORIAL DESCRITIVO', 'Versao inicial.']]), t0);
    writeFile(root, `${OP}/${CLIENT}/Perfil.dwg`, 'dwg', t0);
    writeFile(root, `${OP}/1- Documentos do Cliente/Planilha.gsheet`, '{"url":"x"}', t0);
    writeFile(root, `${OP}/${CLIENT}/TR copia.pdf`, tr, t0);
    writeFile(root, `${OP}/${CLIENT}/Sumido.pdf`, buildPdf([['ARQUIVO QUE SAI DO DISCO']]), t0);
    writeFile(root, `${OP}/${CLIENT}/Ficha.pdf`, buildPdf([['FICHA']]), t0);
    writeFile(root, `${OP}/3 - Cotações/cotacao.pdf`, buildPdf([['COTACAO']]), t0);
    writeFile(root, `${OTHER}/1 - Documentos do Cliente/TR.pdf`, tr, t0);
    writeFile(root, `${OTHER}/4 - Estudo de Custo/Lote 02 (AXIA)/Calculo LT-AXIA-LOTE-02-2026-04_R2.xlsm`, 'axia', t0);
    writeFile(root, `${OTHER}/4 - Estudo de Custo/Lote 04/memoria.pdf`, buildPdf([['MEMORIA']]), t0);

    rootFolderId = (await module.get(RegisterRootFolder).execute(root)).rootFolder.id;
    await inventory.execute(rootFolderId);
    const ops = await opportunities.list();
    opId = ops.find((o) => o.folder === OP)!.id;
    otherId = ops.find((o) => o.folder === OTHER)!.id;

    // Análises anteriores: a proposta entregue, o memorial e o TR da outra oportunidade.
    await analyze.execute(await fileId(opId, DELIVERED));
    await analyze.execute(await fileId(opId, `${CLIENT}/Memorial.pdf`));
    await analyze.execute(await fileId(otherId, '1 - Documentos do Cliente/TR.pdf'));
    // O memorial muda depois da análise; a cotação sai da pasta.
    writeFile(root, `${OP}/${CLIENT}/Memorial.pdf`, buildPdf([['MEMORIAL DESCRITIVO', 'Versao revista com novo traçado.']]), new Date('2026-06-01T12:00:00Z'));
    fs.rmSync(path.join(root, OP, '3 - Cotações', 'cotacao.pdf'));
    await inventory.execute(rootFolderId);
    originals.clear();
    for (const [k, v] of snapshot(root)) originals.set(k, v);
    // Sai do disco sem novo inventário: a conferência do conteúdo não consegue ler.
    fs.rmSync(path.join(root, OP, ...`${CLIENT}/Sumido.pdf`.split('/')));
    originals.delete(path.join(root, OP, ...`${CLIENT}/Sumido.pdf`.split('/')));
  });

  afterAll(async () => {
    await module?.close();
    for (const d of [root, templates]) if (d) fs.rmSync(d, { recursive: true, force: true });
  });

  it('o inventário não pôs nada na fila: nada estava anexado', async () => {
    expect(Number((await db.query(`SELECT count(*) FROM task WHERE type = 'analyze_file'`)).rows[0].count)).toBe(0);
    expect(await opportunities.get(opId)).toMatchObject({ attached: 0, pending: 0, analyzed: 0, analysisStatus: 'not_analyzed' });
  });

  it('anexa e informa a situação de cada documento; só o que precisa de análise entra na fila', async () => {
    const paths = [DELIVERED, DRAFT, `${CLIENT}/ET.pdf`, `${CLIENT}/Memorial.pdf`, `${CLIENT}/Perfil.dwg`, '1- Documentos do Cliente/Planilha.gsheet',
      `${CLIENT}/TR copia.pdf`, `${CLIENT}/Sumido.pdf`, '3 - Cotações/cotacao.pdf'];
    const ids = await Promise.all(paths.map((p) => fileId(opId, p)));
    const r = await docs.attach(opId, ids);

    expect(byPath(r.results, DELIVERED)).toMatchObject({ status: 'analyzed', queued: false, date: expect.any(Date) });
    expect(byPath(r.results, DRAFT)).toMatchObject({ status: 'same_content', detail: DELIVERED, queued: true });
    expect(byPath(r.results, `${CLIENT}/ET.pdf`)).toMatchObject({ status: 'queued', queued: true, alsoAnalyzedIn: [] });
    expect(byPath(r.results, `${CLIENT}/Memorial.pdf`)).toMatchObject({ status: 'changed', queued: true, date: expect.any(Date) });
    expect(byPath(r.results, `${CLIENT}/Perfil.dwg`)).toMatchObject({ status: 'out_of_scope', detail: 'DWG fora da análise', queued: false });
    expect(byPath(r.results, '1- Documentos do Cliente/Planilha.gsheet')).toMatchObject({ status: 'cloud_only', queued: false });
    expect(byPath(r.results, `${CLIENT}/TR copia.pdf`)).toMatchObject({ status: 'queued', queued: true, alsoAnalyzedIn: [{ opportunityId: otherId, folder: OTHER }] });
    expect(byPath(r.results, `${CLIENT}/Sumido.pdf`)).toMatchObject({ status: 'unreadable', queued: true });
    expect(r.refused).toEqual([{ fileId: ids[8], path: '3 - Cotações/cotacao.pdf', reason: 'removido da pasta no último inventário' }]);
    expect(r.results.every((x) => !x.alreadyAttached)).toBe(true);
    expect([r.queued, r.unchecked]).toEqual([5, 0]);

    const queuedFiles = (await db.query(`SELECT f.path FROM task t JOIN file f ON t.key = 'analysis:file:' || f.id WHERE t.status = 'pending' ORDER BY f.path`)).rows.map((x) => x.path);
    expect(queuedFiles).toEqual([`${CLIENT}/ET.pdf`, `${CLIENT}/Memorial.pdf`, `${CLIENT}/Sumido.pdf`, `${CLIENT}/TR copia.pdf`, DRAFT]);
    // Repetir não duplica anexo nem tarefa.
    const again = await docs.attach(opId, [ids[2]]);
    expect([again.queued, again.results[0].alreadyAttached, again.results[0].status]).toEqual([0, true, 'queued']);
  });

  it('arquivo de outra oportunidade: recusa o pedido inteiro', async () => {
    const before = Number((await db.query('SELECT count(*) FROM proposal_document')).rows[0].count);
    const mine = await fileId(opId, `${CLIENT}/Ficha.pdf`);
    const foreign = await fileId(otherId, '1 - Documentos do Cliente/TR.pdf');
    await expect(docs.attach(opId, [mine, foreign])).rejects.toThrow(InvalidInputError);
    await expect(docs.attach(opId, [mine, foreign])).rejects.toThrow(/outra oportunidade; nenhum arquivo foi anexado/);
    expect(Number((await db.query('SELECT count(*) FROM proposal_document')).rows[0].count)).toBe(before);
    await expect(docs.attach(opId, ['999999'])).rejects.toThrow(NotFoundError);
  });

  it('a cópia é analisada sem extrair o texto nem gerar vetores; a lista acompanha a fila', async () => {
    const embeds = gateway.calls.embed;
    await analyze.execute(await fileId(opId, DRAFT));
    expect(gateway.calls.embed).toBe(embeds);
    const copy = (await db.query(`SELECT d.chunk_count, d.text_status FROM document d JOIN file f ON f.id = d.file_id WHERE f.path = $1`, [DRAFT])).rows[0];
    expect(copy).toEqual({ chunk_count: 0, text_status: 'skipped' });
    await db.query(`UPDATE task SET status = 'completed' WHERE key = $1`, [`analysis:file:${await fileId(opId, DRAFT)}`]);

    await analyze.execute(await fileId(opId, `${CLIENT}/ET.pdf`));
    await db.query(`UPDATE task SET status = 'completed' WHERE key = $1`, [`analysis:file:${await fileId(opId, `${CLIENT}/ET.pdf`)}`]);
    // Falha da análise do memorial: a lista mostra o motivo.
    await db.query(`UPDATE task SET status = 'failed', error = 'tempo de leitura esgotado', finished_at = now() WHERE key = $1`,
      [`analysis:file:${await fileId(opId, `${CLIENT}/Memorial.pdf`)}`]);

    const { documents, summary } = await docs.list(opId);
    const at = (p: string) => documents.find((d) => d.path === p)!;
    expect(at(DRAFT)).toMatchObject({ status: 'same_content', detail: DELIVERED });
    expect(at(`${CLIENT}/ET.pdf`)).toMatchObject({ status: 'analyzed', date: expect.any(Date), origin: 'user' });
    expect(at(`${CLIENT}/Memorial.pdf`)).toMatchObject({ status: 'failed', detail: 'tempo de leitura esgotado' });
    expect(at(`${CLIENT}/TR copia.pdf`)).toMatchObject({ status: 'queued', alsoAnalyzedIn: [{ folder: OTHER }] });
    expect(summary).toEqual({ attached: 8, analyzed: 3, queued: 2, pending: 0, failed: 1, outOfScope: 2, removed: 0 });
  });

  it('situação e andamento da oportunidade contam só os anexados', async () => {
    // Anexados analisáveis: 6 (fora o DWG e o atalho do Drive); analisados: a entregue, a cópia, a ET e o memorial (análise anterior).
    expect(await opportunities.get(opId)).toMatchObject({ files: 9, attached: 8, attachedAnalyzable: 6, analyzed: 4, pending: 3, queued: 2, analysisStatus: 'analyzing' });
  });

  it('lista de arquivos para anexar marca os anexados', async () => {
    const files = await docs.files(opId);
    const at = (p: string) => files.find((f) => f.path === p)!;
    expect(at(DELIVERED)).toMatchObject({ attached: true, attachment: { status: 'analyzed' } });
    expect(at(`${CLIENT}/Ficha.pdf`)).toMatchObject({ attached: false, attachment: { status: 'to_analyze' } });
    expect(files.find((f) => f.path === '3 - Cotações/cotacao.pdf')).toBeUndefined();
  });

  it('orçamento de tempo esgotado: vai para a fila sem conferir o conteúdo', async () => {
    const quick = new ProposalDocuments(opportunities, module.get(PROPOSAL_DOCUMENT_REPOSITORY), module.get(FILE_HASHER), module.get(TASK_QUEUE),
      module.get(UNIT_OF_WORK), { hashBudgetMs: 0 });
    const id = await fileId(opId, `${CLIENT}/Ficha.pdf`);
    const r = await quick.attach(opId, [id]);
    expect([r.unchecked, r.queued, r.results[0].status]).toEqual([1, 1, 'queued']);
    expect((await db.query('SELECT hash FROM file WHERE id = $1', [id])).rows[0].hash).toBeNull();
  });

  it('retirar: a análise concluída fica, a pendente é cancelada', async () => {
    const et = await fileId(opId, `${CLIENT}/ET.pdf`);
    expect(await docs.detach(opId, et)).toEqual({ detached: true, cancelled: 0 });
    expect(Number((await db.query('SELECT count(*) FROM document WHERE file_id = $1', [et])).rows[0].count)).toBeGreaterThan(0);
    const trCopy = await fileId(opId, `${CLIENT}/TR copia.pdf`);
    expect(await docs.detach(opId, trCopy)).toEqual({ detached: true, cancelled: 1 });
    expect((await db.query('SELECT status FROM task WHERE key = $1', [`analysis:file:${trCopy}`])).rows[0].status).toBe('cancelled');
    await expect(docs.detach(opId, trCopy)).rejects.toThrow(/não está anexado/);
    expect((await docs.list(opId)).documents.map((d) => d.path)).not.toContain(`${CLIENT}/ET.pdf`);
  });

  it('alteração futura de documento retirado não entra na fila', async () => {
    writeFile(root, `${OP}/${CLIENT}/ET.pdf`, buildPdf([['ESPECIFICACAO TECNICA', 'Revisao B.']]), new Date('2026-07-01T12:00:00Z'));
    const r = await inventory.execute(rootFolderId);
    expect(r).toMatchObject({ changed: 1, queued: 0 });
    const original = path.join(root, OP, ...`${CLIENT}/ET.pdf`.split('/'));
    originals.set(original, { size: fs.statSync(original).size, mtime: fs.statSync(original).mtimeMs, hash: createHash('sha256').update(fs.readFileSync(original)).digest('hex') });
  });

  it('carga inicial: arquivos com análise viram anexos; a fila de não anexados é cancelada', async () => {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0014_proposal_documents.sql'), 'utf8');
    const backfill = sql.slice(sql.indexOf('INSERT INTO proposal_document'));
    const tasksBefore = Number((await db.query('SELECT count(*) FROM task')).rows[0].count);
    await db.query('DELETE FROM proposal_document');
    // Tarefa de trabalhador interrompido (trava vencida) de arquivo não anexado, e uma em execução com trava válida.
    const dwg = await fileId(opId, `${CLIENT}/Perfil.dwg`);
    const quote = await fileId(opId, '3 - Cotações/cotacao.pdf');
    await db.query(`INSERT INTO task (type, status, payload, key, locked_until, started_at) VALUES
      ('analyze_file', 'running', jsonb_build_object('fileId', $1::text), 'analysis:file:' || $1, now() - interval '1 hour', now() - interval '2 hours'),
      ('analyze_file', 'running', jsonb_build_object('fileId', $2::text), 'analysis:file:' || $2, now() + interval '1 hour', now())`, [dwg, quote]);
    await db.query(backfill);
    const rows = (await db.query(`SELECT o.folder, f.path, p.origin FROM proposal_document p JOIN file f ON f.id = p.file_id
      JOIN opportunity o ON o.id = p.opportunity_id ORDER BY o.folder, f.path`)).rows;
    // Com análise: a entregue, a cópia, o memorial, a ET e o TR da outra oportunidade.
    // Ficam de fora: a Ficha (só na fila), a TR copia (tarefa cancelada), o DWG, o atalho do Drive, a cotação e o Sumido.
    expect(rows.map((r) => `${r.folder} | ${r.path}`)).toEqual([
      `${OTHER} | 1 - Documentos do Cliente/TR.pdf`,
      `${OP} | ${CLIENT}/ET.pdf`, `${OP} | ${CLIENT}/Memorial.pdf`,
      `${OP} | ${DRAFT}`, `${OP} | ${DELIVERED}`,
    ]);
    expect(new Set(rows.map((r) => r.origin))).toEqual(new Set(['migration']));
    // A fila pendente de arquivo não anexado é cancelada, sem criar tarefa nova (só as duas inseridas acima).
    expect(Number((await db.query('SELECT count(*) FROM task')).rows[0].count)).toBe(tasksBefore + 2);
    const last = async (id: string) => (await db.query('SELECT status FROM task WHERE key = $1 ORDER BY id DESC LIMIT 1', [`analysis:file:${id}`])).rows[0].status;
    expect([await last(dwg), await last(quote)]).toEqual(['cancelled', 'running']);
    const ficha = (await db.query(`SELECT t.status, t.error FROM task t JOIN file f ON t.key = 'analysis:file:' || f.id
      WHERE f.path = $1 ORDER BY t.id DESC LIMIT 1`, [`${CLIENT}/Ficha.pdf`])).rows[0];
    expect(ficha.status).toBe('cancelled');
    expect(ficha.error).toMatch(/não anexado/);
    const pendingUnattached = (await db.query(`SELECT count(*) FROM task t WHERE t.type = 'analyze_file' AND t.status = 'pending'
      AND NOT EXISTS (SELECT 1 FROM proposal_document p WHERE p.file_id = (t.payload->>'fileId')::bigint)`)).rows[0].count;
    expect(Number(pendingUnattached)).toBe(0);
  });

  it('os arquivos originais não foram alterados', () => {
    const now = snapshot(root);
    for (const [file, before] of originals) expect(now.get(file), file).toEqual(before);
  });
});

describe.skipIf(noDatabase)('planilha da proposta e planilha-modelo', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let templates: string;
  let costTemplates: CostTemplates;
  let opId: string;
  let auctionId: string;
  const t0 = new Date('2026-05-01T12:00:00Z');

  beforeAll(async () => {
    await resetTestDatabase();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-cost-template-'));
    templates = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-templates-'));
    writeFile(templates, 'planilhas/Modelo Calculo LT.xlsm', 'modelo', t0);
    writeFile(templates, 'planilhas/~$Modelo Calculo LT.xlsm', 'trava', t0);
    writeFile(templates, 'planilhas/leia-me.txt', 'texto', t0);
    writeFile(root, `${OP}/1- Documentos do Cliente/ET.pdf`, 'et', t0);
    writeFile(root, `${OTHER}/4 - Estudo de Custo/Lote 02 (AXIA)/Calculo LT-AXIA-LOTE-02-2026-04_R2.xlsm`, 'axia', t0);
    writeFile(root, `${OTHER}/4 - Estudo de Custo/Lote 04/memoria.pdf`, 'memoria', t0);
    ({ module, db } = await createTestModule({ TEMPLATES_DIR: templates }));
    const id = (await module.get(RegisterRootFolder).execute(root)).rootFolder.id;
    await module.get(RunInventory).execute(id);
    const ops = await module.get(OpportunityQueries).list();
    opId = ops.find((o) => o.folder === OP)!.id;
    auctionId = ops.find((o) => o.folder === OTHER)!.id;
    costTemplates = module.get(CostTemplates);
  });

  afterAll(async () => {
    await module?.close();
    for (const d of [root, templates]) if (d) fs.rmSync(d, { recursive: true, force: true });
  });

  it('lista só as planilhas XLSX e XLSM da pasta de modelos', async () => {
    const r = await costTemplates.available();
    expect(r.folder).toBe(path.join(templates, 'planilhas'));
    expect(r.templates.map((t) => t.name)).toEqual(['Modelo Calculo LT.xlsm']);
  });

  it('oportunidade sem planilha de custo: escolhe o modelo, que não habilita extração', async () => {
    expect((await costTemplates.proposalWorkbook(opId)).scopes).toEqual([{ scope: '', current: null, versions: 0, template: null }]);
    await expect(costTemplates.choose(opId, '', 'Outro.xlsm')).rejects.toThrow(/não está em/);
    await expect(costTemplates.choose(opId, '../segredo.xlsm', 'Modelo Calculo LT.xlsm')).rejects.toThrow(/fora da oportunidade/);
    const r = await costTemplates.choose(opId, '', 'Modelo Calculo LT.xlsm');
    expect(r.scopes[0]).toMatchObject({ scope: '', current: null, template: { fileName: 'Modelo Calculo LT.xlsm', found: true, selectedAt: expect.any(Date) } });
    expect(Number((await db.query('SELECT count(*) FROM extraction')).rows[0].count)).toBe(0);
  });

  it('estudo de leilão: modelo por lote; a vigente indicada substitui o modelo do lote', async () => {
    const view = await costTemplates.proposalWorkbook(auctionId);
    expect(view.scopes.map((s) => [s.scope, s.versions])).toEqual([['Lote 02 (AXIA)', 1], ['Lote 04', 0]]);
    await costTemplates.choose(auctionId, 'Lote 04', 'Modelo Calculo LT.xlsm');
    await costTemplates.choose(auctionId, 'Lote 02 (AXIA)', 'Modelo Calculo LT.xlsm');
    const axia = (await db.query(`SELECT id::text FROM file WHERE name LIKE 'Calculo LT-AXIA%'`)).rows[0].id;
    await module.get(SelectCostStudy).execute(auctionId, { scope: 'Lote 02 (AXIA)', current: { fileId: axia, reidi: null } });
    const after = await costTemplates.proposalWorkbook(auctionId);
    expect(after.scopes.map((s) => [s.scope, s.current?.fileId ?? null, s.template?.fileName ?? null])).toEqual([
      ['Lote 02 (AXIA)', axia, null], ['Lote 04', null, 'Modelo Calculo LT.xlsm'],
    ]);
    expect((await db.query(`SELECT scope FROM cost_study_template WHERE opportunity_id = $1`, [auctionId])).rows).toEqual([{ scope: 'Lote 04' }]);
    await expect(costTemplates.choose(auctionId, 'Lote 02 (AXIA)', 'Modelo Calculo LT.xlsm')).rejects.toThrow(ConflictError);
  });

  it('modelo apagado da pasta de templates: aparece com o aviso', async () => {
    fs.rmSync(path.join(templates, 'planilhas', 'Modelo Calculo LT.xlsm'));
    const r = await costTemplates.proposalWorkbook(opId);
    expect(r.templates).toEqual([]);
    expect(r.scopes[0].template).toMatchObject({ fileName: 'Modelo Calculo LT.xlsm', found: false });
    await expect(costTemplates.choose(opId, '', 'Modelo Calculo LT.xlsm')).rejects.toThrow(/Nenhuma planilha-modelo foi fornecida/);
  });

  it('retirar o modelo', async () => {
    expect((await costTemplates.remove(opId, '')).scopes[0].template).toBeNull();
    await expect(costTemplates.remove(opId, '')).rejects.toThrow(NotFoundError);
  });
});
