import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BrowseFolders } from '../../../src/modules/inventory/application/browse-folders.use-case.js';
import { OpportunityQueries } from '../../../src/modules/inventory/application/opportunity-queries.js';
import { ProposalDocuments } from '../../../src/modules/inventory/application/proposal-documents.use-case.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RootFolderQueries } from '../../../src/modules/inventory/application/root-folder-queries.js';
import { RootFolderRemoval } from '../../../src/modules/inventory/application/root-folder-removal.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { SelectCostStudy } from '../../../src/modules/inventory/application/select-cost-study.use-case.js';
import { inventoryRefusal, purgeRefusal } from '../../../src/modules/inventory/domain/root-folder-removal.js';
import type { Database } from '../../../src/shared/database/database.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const COST = '2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm';

describe('remoção de pasta raiz: regra', () => {
  const active = { name: 'BRA-2026', removedAt: null };
  const removed = { name: 'BRA-2026', removedAt: new Date('2026-12-02T12:00:00Z') };

  it('pasta removida não é inventariada', () => {
    expect(inventoryRefusal(active)).toBeNull();
    expect(inventoryRefusal(removed)).toContain('foi removida');
  });

  it('apagar dados: só pasta removida e com o nome digitado igual', () => {
    expect(purgeRefusal(active, 'BRA-2026')).toContain('está ativa');
    expect(purgeRefusal(removed, 'bra-2026')).toContain('Digite o nome da pasta');
    expect(purgeRefusal(removed, '')).toContain('Digite o nome da pasta');
    expect(purgeRefusal(removed, ' BRA-2026 ')).toBeNull();
  });
});

describe.skipIf(noDatabase)('remoção de pasta raiz', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let parent: string;
  let id: string;
  let register: RegisterRootFolder;
  let inventory: RunInventory;
  let removal: RootFolderRemoval;
  let opportunities: OpportunityQueries;
  const t0 = new Date('2026-05-01T12:00:00Z');
  const count = async (sql: string, params: unknown[] = []) => Number((await db.query(sql, params)).rows[0].count);
  const pendingAnalyses = () => count(`SELECT count(*) FROM task WHERE type = 'analyze_file' AND status = 'pending'`);

  beforeAll(async () => {
    await resetTestDatabase();
    ({ module, db } = await createTestModule());
    register = module.get(RegisterRootFolder);
    inventory = module.get(RunInventory);
    removal = module.get(RootFolderRemoval);
    opportunities = module.get(OpportunityQueries);
    parent = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-removal-'));
    root = path.join(parent, 'BRA-2026');
    writeFile(root, `${OP}/1- Documentos do Cliente/ET.pdf`, 'especificacao', t0);
    writeFile(root, `${OP}/${COST}`, 'r1', t0);
    id = (await register.execute(root)).rootFolder.id;
    await inventory.execute(id);
    // Os dois arquivos anexados à proposta entram na fila (add-proposal-documents).
    const files = (await db.query('SELECT id::text FROM file ORDER BY id')).rows.map((x) => x.id);
    await module.get(ProposalDocuments).attach((await opportunities.list())[0].id, files);
    // Simula a análise já feita da especificação; a da planilha continua pendente.
    await db.query(`UPDATE file SET analysis_status = 'analyzed', analyzed_at = now(), analyzed_size = size, analyzed_modified_at = modified_at
      WHERE path = '1- Documentos do Cliente/ET.pdf'`);
    await db.query(`UPDATE task SET status = 'completed' WHERE key = (SELECT 'analysis:file:' || id FROM file WHERE path = '1- Documentos do Cliente/ET.pdf')`);
    const op = (await opportunities.list())[0];
    const cost = (await db.query(`SELECT id::text FROM file WHERE name LIKE 'Calculo LT%'`)).rows[0].id;
    await module.get(SelectCostStudy).execute(op.id, { scope: '', current: { fileId: cost, reidi: null } });
  });

  afterAll(async () => {
    await module?.close();
    if (parent) fs.rmSync(parent, { recursive: true, force: true });
  });

  it('remover: sai das listas, cancela análises pendentes e guarda os dados', async () => {
    expect(await pendingAnalyses()).toBe(1);
    const r = await removal.remove(id);
    expect(r.rootFolder.removedAt).toBeInstanceOf(Date);
    expect(r.cancelledTasks).toBe(2); // o inventário pendente do registro e a análise da planilha
    expect(await count(`SELECT count(*) FROM task WHERE type = 'inventory_root_folder' AND status = 'pending'`)).toBe(0);
    expect(await pendingAnalyses()).toBe(0);
    expect(await opportunities.list()).toEqual([]);
    expect((await module.get(RootFolderQueries).list()).map((f) => [f.id, !!f.removedAt])).toEqual([[id, true]]);
    expect(await count('SELECT count(*) FROM file')).toBe(2);
    expect(await count('SELECT count(*) FROM cost_study_selection')).toBe(1);
    // Repetir não muda nada; os originais continuam lá.
    await removal.remove(id);
    expect(fs.existsSync(path.join(root, OP, '1- Documentos do Cliente/ET.pdf'))).toBe(true);
  });

  it('pasta removida não é inventariada e não conta como registrada no navegador', async () => {
    await expect(register.enqueueInventory(id)).rejects.toThrow(/foi removida/);
    await expect(inventory.execute(id)).rejects.toThrow(/foi removida/);
    await expect(removal.purge(id, 'outro')).rejects.toThrow(/Digite o nome/);
  });

  it('pasta mãe pode ser registrada enquanto a filha está removida; reativar a filha é recusado', async () => {
    const mother = await register.execute(parent);
    await expect(register.execute(root)).rejects.toThrow(/está dentro da pasta já registrada/);
    await removal.remove(mother.rootFolder.id);
    await removal.purge(mother.rootFolder.id, path.basename(parent));
  });

  it('reativar: volta às listas e o inventário não reanalisa o que não mudou', async () => {
    const r = await register.execute(root);
    expect([r.rootFolder.id, r.reactivated, r.rootFolder.removedAt]).toEqual([id, true, null]);
    const inv = await inventory.execute(id);
    expect(inv).toMatchObject({ added: 0, changed: 0, removed: 0, unchanged: 2 });
    expect((await opportunities.list()).map((o) => o.folder)).toEqual([OP]);
    expect((await db.query(`SELECT analysis_status FROM file WHERE path = '1- Documentos do Cliente/ET.pdf'`)).rows[0].analysis_status).toBe('analyzed');
    expect(await count('SELECT count(*) FROM cost_study_selection')).toBe(1);
  });

  it('apagar dados: só depois de remover e com o nome; apaga em cascata, não os originais', async () => {
    await expect(removal.purge(id, 'BRA-2026')).rejects.toThrow(/está ativa/);
    await removal.remove(id);
    const r = await removal.purge(id, 'BRA-2026');
    expect(r).toMatchObject({ rootFolderId: id, name: 'BRA-2026', files: 2 });
    for (const t of ['root_folder', 'opportunity', 'file', 'inventory', 'cost_study_selection']) expect(await count(`SELECT count(*) FROM ${t}`)).toBe(0);
    expect(fs.existsSync(path.join(root, OP, COST))).toBe(true);
    await expect(removal.remove(id)).rejects.toThrow(/não encontrada/);
  });

  it('navegador: pasta removida aparece marcada e não bloqueia a vizinha', async () => {
    const again = await register.execute(root);
    await removal.remove(again.rootFolder.id);
    const browse = new BrowseFolders(
      [parent],
      { realPath: async (p) => p, entries: async () => ({ folders: ['BRA-2026'], links: [] }), drives: async () => [], shortcutTargets: async () => [] },
      module.get(RootFolderQueries)['rootFolders'],
      { outputDir: path.join(parent, '..', 'rag-saida'), templatesDir: path.join(parent, '..', 'rag-templates') },
    );
    const l = await browse.execute(parent);
    expect([l.blocked, l.folders[0].registered, l.folders[0].removed]).toEqual([null, false, true]);
  });
});
