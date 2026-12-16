import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpportunityQueries } from '../../../src/modules/inventory/application/opportunity-queries.js';
import { ProposalDocuments } from '../../../src/modules/inventory/application/proposal-documents.use-case.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RootFolderQueries } from '../../../src/modules/inventory/application/root-folder-queries.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { SelectCostStudy } from '../../../src/modules/inventory/application/select-cost-study.use-case.js';
import { ANALYZE_FILE_TASK } from '../../../src/modules/inventory/application/task-types.js';
import type { Database } from '../../../src/shared/database/database.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const AUCTION = '004-2026';

describe.skipIf(noDatabase)('inventário', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let register: RegisterRootFolder;
  let inventory: RunInventory;
  let opportunities: OpportunityQueries;
  let select: SelectCostStudy;
  let documents: ProposalDocuments;
  let rootFolderId: string;
  const t0 = new Date('2026-05-01T12:00:00Z');

  const file = async (p: string) => (await db.query('SELECT * FROM file WHERE path = $1', [p])).rows[0];
  const pendingAnalyses = async () =>
    Number((await db.query(`SELECT count(*) FROM task WHERE type = $1 AND status = 'pending'`, [ANALYZE_FILE_TASK])).rows[0].count);

  beforeAll(async () => {
    await resetTestDatabase();
    ({ module, db } = await createTestModule());
    register = module.get(RegisterRootFolder);
    inventory = module.get(RunInventory);
    opportunities = module.get(OpportunityQueries);
    select = module.get(SelectCostStudy);
    documents = module.get(ProposalDocuments);
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-inventory-'));
    writeFile(root, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/ET.pdf`, 'especificacao', t0);
    writeFile(root, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/Perfil.dwg`, 'dwg', t0);
    writeFile(root, `${OP}/1- Documentos do Cliente/Planilha.gsheet`, '{"url":"x"}', t0);
    writeFile(root, `${OP}/1- Documentos do Cliente/desktop.ini`, '[x]', t0);
    writeFile(root, `${OP}/5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf`, 'pt r1', t0);
    writeFile(root, `${OP}/2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm`, 'r1', t0);
    writeFile(root, `${OP}/2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.xlsm`, 'r2', t0);
    writeFile(root, `${OP}/2 - Estudo de Custo/2.1 - Planilha Custo/Plano de Ataque.xlsx`, 'pequeno', t0);
    writeFile(root, `${AUCTION}/4 - Estudo de Custo/Lote 04/Lote 4 (V08d) - CIERRE.xlsm`, 16_000_000, t0);
    writeFile(root, `${AUCTION}/4 - Estudo de Custo/Lote 04/Lote 4 (V08d) - SIN ANTICIPO.xlsm`, 16_000_000, t0);
    writeFile(root, `${AUCTION}/4 - Estudo de Custo/Lote 02 (AXIA)/Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm`, 'axia', t0);
    writeFile(root, 'solto.txt', 'arquivo na raiz não é oportunidade', t0);
  });

  afterAll(async () => {
    await module?.close();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it('recusa pasta inexistente e informa o motivo', async () => {
    await expect(register.execute(path.join(root, 'nao-existe'))).rejects.toThrow(/não existe/);
    await expect(register.execute(path.join(root, 'solto.txt'))).rejects.toThrow(/não uma pasta/);
    await expect(register.execute('relativo/pasta')).rejects.toThrow(/não é absoluto/);
  });

  it('registra a pasta válida e põe o inventário na fila', async () => {
    const r = await register.execute(root);
    rootFolderId = r.rootFolder.id;
    expect(r.task).toMatchObject({ type: 'inventory_root_folder', status: 'pending' });
    expect((await register.execute(root)).alreadyRegistered).toBe(true);
  });

  it('primeiro inventário: oportunidades e arquivos registrados, nenhuma análise na fila', async () => {
    const r = await inventory.execute(rootFolderId);
    expect(r).toMatchObject({ opportunities: 2, files: 10, added: 10, changed: 0, removed: 0, outOfScope: 1, cloudOnly: 1 });
    // Só os documentos anexados à proposta são analisados (add-proposal-documents).
    expect(r.queued).toBe(0);
    expect(await pendingAnalyses()).toBe(0);

    const ops = await opportunities.list();
    expect(ops.map((o) => [o.code, o.category, o.projectType, o.client, o.project])).toEqual([
      ['004-2026', 'auction_study', null, null, null],
      ['2026-050', 'proposal', 'LT', 'ENGIE', 'Asa Branca'],
    ]);
    // Nada anexado: "Não analisada", com 0 documentos a analisar.
    expect(ops[1]).toMatchObject({
      files: 7, attached: 0, attachedAnalyzable: 0, outOfScope: 1, cloudOnly: 1, pending: 0, analyzed: 0, queued: 0, running: 0,
      analysisStatus: 'not_analyzed', costVersions: 2,
    });
    expect(ops[0]).toMatchObject({ files: 3, queued: 0, costVersions: 3 });
    expect((await db.query('SELECT DISTINCT queued FROM file_event')).rows).toEqual([{ queued: false }]);

    expect(await file('5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf')).toMatchObject({
      section: 'Proposta Entregue', revision: 'R1', state: 'new', analysis_status: 'pending',
    });
    expect((await file('5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf')).delivery_date.toISOString().slice(0, 10)).toBe('2026-06-03');
    expect(await file('1- Documentos do Cliente/01 - 25.03.2026/Perfil.dwg')).toMatchObject({ analysis_status: 'out_of_scope' });
    expect(await file('1- Documentos do Cliente/desktop.ini')).toBeUndefined();
  });

  it('repetir o inventário sem mudanças não encaminha nada', async () => {
    const r = await inventory.execute(rootFolderId);
    expect(r).toMatchObject({ added: 0, changed: 0, removed: 0, unchanged: 10, queued: 0 });
    expect(await pendingAnalyses()).toBe(0);
    expect((await db.query(`SELECT DISTINCT state FROM file`)).rows.map((x) => x.state)).toEqual(['unchanged']);
  });

  it('arquivo alterado é marcado e mantém o registro da análise anterior; só o anexado volta à fila', async () => {
    const pt = '5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf';
    const et = '1- Documentos do Cliente/01 - 25.03.2026/ET.pdf';
    const op = (await opportunities.list()).find((o) => o.code === '2026-050')!;
    const before = await file(pt);
    expect((await documents.attach(op.id, [before.id])).queued).toBe(1);
    // Simula a análise feita por uma mudança futura.
    await db.query(`UPDATE task SET status = 'completed' WHERE key = $1`, [`analysis:file:${before.id}`]);
    await db.query(
      `UPDATE file SET analysis_status = 'analyzed', analyzed_at = now(), analyzed_size = size, analyzed_modified_at = modified_at WHERE id = $1`, [before.id],
    );
    writeFile(root, `${OP}/${pt}`, 'pt r1 com alteração', new Date('2026-06-10T12:00:00Z'));
    writeFile(root, `${OP}/${et}`, 'especificacao revista', new Date('2026-06-10T12:00:00Z'));
    const r = await inventory.execute(rootFolderId);
    expect(r).toMatchObject({ added: 0, changed: 2, removed: 0, queued: 1 });
    // Não anexado: alterado e a analisar, mas fora da fila.
    const etAfter = await file(et);
    expect(etAfter).toMatchObject({ state: 'changed', analysis_status: 'pending' });
    expect((await db.query('SELECT count(*)::int AS n FROM task WHERE key = $1', [`analysis:file:${etAfter.id}`])).rows[0].n).toBe(0);
    expect((await db.query(`SELECT queued FROM file_event WHERE file_id = $1 AND state = 'changed'`, [etAfter.id])).rows[0].queued).toBe(false);
    const after = await file(pt);
    expect(after).toMatchObject({ state: 'changed', analysis_status: 'pending', analyzed_size: before.size });
    expect(after.analyzed_at).not.toBeNull();
    expect(after.hash).toMatch(/^[0-9a-f]{64}$/);
    const ev = (await db.query(`SELECT * FROM file_event WHERE file_id = $1 AND state = 'changed'`, [before.id])).rows[0];
    expect(ev).toMatchObject({ size_before: before.size, queued: true });
    // O anexado alterado volta à fila: a fila conta tarefas pendentes e em execução.
    await db.query(`UPDATE task SET status = 'running' WHERE key = $1 AND status = 'pending'`, [`analysis:file:${before.id}`]);
    expect((await opportunities.list()).find((o) => o.code === '2026-050')).toMatchObject({ attached: 1, analyzed: 1, pending: 1, queued: 1, running: 1, analysisStatus: 'analyzing' });
    await db.query(`UPDATE task SET status = 'pending' WHERE key = $1 AND status = 'running'`, [`analysis:file:${before.id}`]);
  });

  it('só a data mudou e o conteúdo é o mesmo: o hash confirma que está inalterado', async () => {
    const pt = '5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf';
    fs.utimesSync(path.join(root, OP, ...pt.split('/')), new Date(), new Date('2026-06-20T12:00:00Z'));
    const r = await inventory.execute(rootFolderId);
    expect(r).toMatchObject({ changed: 0, queued: 0 });
    expect((await file(pt)).modified_at.toISOString()).toBe('2026-06-20T12:00:00.000Z');
  });

  it('arquivo removido e arquivo novo', async () => {
    const op = (await opportunities.list()).find((o) => o.code === '2026-050')!;
    const r1 = await file('2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm');
    await documents.attach(op.id, [r1.id]);
    fs.rmSync(path.join(root, OP, '2 - Estudo de Custo', '2.1 - Planilha Custo', 'Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm'));
    writeFile(root, `${OP}/3 - Cotações/3.1 - Enviado/cotacao.pdf`, 'cotação');
    const r = await inventory.execute(rootFolderId);
    // O novo não está anexado: fica a analisar, sem fila. O removido anexado tem a análise pendente cancelada.
    expect(r).toMatchObject({ added: 1, removed: 1, queued: 0 });
    expect(await file('3 - Cotações/3.1 - Enviado/cotacao.pdf')).toMatchObject({ state: 'new', analysis_status: 'pending' });
    const removed = await file('2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm');
    expect(removed.state).toBe('removed');
    expect((await db.query('SELECT status FROM task WHERE key = $1', [`analysis:file:${removed.id}`])).rows[0].status).toBe('cancelled');
  });

  it('pasta ilegível não faz os arquivos conhecidos parecerem removidos', async () => {
    if (process.platform === 'win32' || process.getuid?.() === 0) return; // sem chmod efetivo
    const dir = path.join(root, OP, '1- Documentos do Cliente');
    fs.chmodSync(dir, 0o000);
    try {
      const r = await inventory.execute(rootFolderId);
      expect(r.removed).toBe(0);
      expect(r.errors[0].path).toBe(`${OP}/1- Documentos do Cliente`);
    } finally {
      fs.chmodSync(dir, 0o755);
    }
  });

  it('lista as versões da planilha de custo e só grava o vigente indicado pelo usuário', async () => {
    const op = (await opportunities.list()).find((o) => o.code === '2026-050')!;
    const cs = await opportunities.costStudy(op.id);
    expect(cs.scopes.map((s) => s.scope)).toEqual(['']);
    // Plano de Ataque.xlsx é pequeno e não tem "Calculo LT" no nome; a R1 foi removida.
    expect(cs.scopes[0].versions.map((v) => v.name)).toEqual(['Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.xlsm']);
    expect(cs.scopes[0].selection).toEqual([]);
    expect(op.selections).toEqual([]);

    const r2 = cs.scopes[0].versions[0];
    await select.execute(op.id, { scope: '', current: { fileId: r2.id, reidi: 'with_reidi' } });
    expect((await opportunities.get(op.id)).selections).toEqual([
      { scope: '', role: 'current', reidi: 'with_reidi', fileId: r2.id, name: r2.name, revision: 'R2' },
    ]);
  });

  it('estudo de leilão: um vigente por lote, com a variante sem REIDI', async () => {
    const op = (await opportunities.list()).find((o) => o.code === AUCTION)!;
    const cs = await opportunities.costStudy(op.id);
    expect(cs.scopes.map((s) => s.scope)).toEqual(['Lote 02 (AXIA)', 'Lote 04']);
    const lot4 = cs.scopes[1].versions;
    const cierre = lot4.find((v) => v.name.includes('CIERRE'))!;
    const sin = lot4.find((v) => v.name.includes('SIN ANTICIPO'))!;
    const axia = cs.scopes[0].versions[0];

    await expect(select.execute(op.id, { scope: 'Lote 04', current: { fileId: axia.id, reidi: null } }))
      .rejects.toThrow(/não é uma planilha de custo do escopo "Lote 04"/);
    await expect(select.execute(op.id, {
      scope: 'Lote 04', current: { fileId: cierre.id, reidi: 'with_reidi' }, variant: { fileId: sin.id, reidi: 'with_reidi' },
    })).rejects.toThrow(/outra classificação/);

    await select.execute(op.id, { scope: 'Lote 04', current: { fileId: cierre.id, reidi: 'with_reidi' }, variant: { fileId: sin.id, reidi: 'without_reidi' } });
    await select.execute(op.id, { scope: 'Lote 02 (AXIA)', current: { fileId: axia.id, reidi: 'with_reidi' } });
    // Nova indicação substitui a anterior do mesmo escopo, sem tocar no outro lote.
    await select.execute(op.id, { scope: 'Lote 04', current: { fileId: sin.id, reidi: null } });
    const s = (await opportunities.get(op.id)).selections;
    expect(s.map((x) => [x.scope, x.role, x.reidi, x.fileId])).toEqual([
      ['Lote 02 (AXIA)', 'current', 'with_reidi', axia.id],
      ['Lote 04', 'current', null, sin.id],
    ]);
  });

  it('pasta de oportunidade apagada: oportunidade e arquivos dados como removidos', async () => {
    const away = path.join(root, '..', `${path.basename(root)}-auction-away`);
    fs.renameSync(path.join(root, AUCTION), away);
    try {
      const r = await inventory.execute(rootFolderId);
      expect(r.opportunities).toBe(1);
      expect(r.removed).toBe(3);
      expect((await opportunities.list()).map((o) => o.code)).toEqual(['2026-050']);
    } finally {
      fs.renameSync(away, path.join(root, AUCTION));
    }
  });

  it('histórico de inventário', async () => {
    const h = await module.get(RootFolderQueries).history(rootFolderId);
    expect(h.length).toBeGreaterThanOrEqual(6);
    expect(h.every((i) => i.status === 'completed')).toBe(true);
  });
});
