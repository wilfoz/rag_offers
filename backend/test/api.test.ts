import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureHttpApp } from '../src/http-app.js';
import { RunInventory } from '../src/modules/inventory/application/run-inventory.use-case.js';
import { createTestModule, noDatabase, resetTestDatabase } from './support/test-app.js';

describe.skipIf(noDatabase)('rotas da API', () => {
  let app: INestApplication;
  let root: string;

  beforeAll(async () => {
    await resetTestDatabase();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-api-'));
    // Pasta de templates sem planilhas-modelo.
    const { module } = await createTestModule({ TEMPLATES_DIR: path.join(root, '..', `${path.basename(root)}-templates`) });
    app = configureHttpApp(module.createNestApplication());
    await app.init();
    fs.mkdirSync(path.join(root, '2026-050 - LT - ENGIE - Asa Branca', '1- Documentos do Cliente'), { recursive: true });
    fs.writeFileSync(path.join(root, '2026-050 - LT - ENGIE - Asa Branca', '1- Documentos do Cliente', 'ET.pdf'), 'pdf');
  });

  afterAll(async () => {
    await app?.close();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it('GET /api/health', async () => {
    expect((await request(app.getHttpServer()).get('/api/health')).body).toEqual({ ok: true });
  });

  it('POST /api/root-folders recusa caminho inexistente com o motivo', async () => {
    const r = await request(app.getHttpServer()).post('/api/root-folders').send({ path: path.join(root, 'nada') });
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/não existe/);
  });

  it('POST /api/root-folders valida o corpo', async () => {
    expect((await request(app.getHttpServer()).post('/api/root-folders').send({})).status).toBe(400);
  });

  it('registra, inventaria e lista; abre o arquivo original', async () => {
    const srv = app.getHttpServer();
    const reg = await request(srv).post('/api/root-folders').send({ path: root });
    expect(reg.status).toBe(201);
    expect(reg.body.task.type).toBe('inventory_root_folder');
    // Executa o inventário como o trabalhador faria.
    await app.get(RunInventory).execute(reg.body.rootFolder.id, reg.body.task.id);

    const ops = await request(srv).get('/api/opportunities');
    expect(ops.status).toBe(200);
    expect(ops.body).toHaveLength(1);
    // Nada anexado à proposta: nenhuma análise na fila (add-proposal-documents).
    expect(ops.body[0]).toMatchObject({ code: '2026-050', client: 'ENGIE', files: 1, attached: 0, queued: 0, analysisStatus: 'not_analyzed' });

    const files = await request(srv).get(`/api/opportunities/${ops.body[0].id}/files`);
    expect(files.body[0]).toMatchObject({
      name: 'ET.pdf', section: 'Documentos do Cliente', state: 'new', analysisStatus: 'pending', attached: false, attachment: { status: 'to_analyze' },
    });

    const content = await request(srv).get(`/api/files/${files.body[0].id}/content`);
    expect(content.status).toBe(200);
    expect(content.headers['content-type']).toBe('application/pdf');
    expect(content.body.toString()).toBe('pdf');

    const folders = await request(srv).get('/api/root-folders');
    expect(folders.body[0]).toMatchObject({ path: root, opportunities: 1, lastTask: { type: 'inventory_root_folder' } });
    expect(folders.body[0].lastInventory).toMatchObject({ added: 1, queued: 0 });
    expect((await request(srv).get(`/api/tasks/${reg.body.task.id}`)).body).toMatchObject({ type: 'inventory_root_folder' });
  });

  it('PUT cost-study/selection valida o corpo e o arquivo', async () => {
    const srv = app.getHttpServer();
    const op = (await request(srv).get('/api/opportunities')).body[0];
    const f = (await request(srv).get(`/api/opportunities/${op.id}/files`)).body[0];
    const invalid = await request(srv).put(`/api/opportunities/${op.id}/cost-study/selection`).send({ scope: '', current: { fileId: 'x' } });
    expect(invalid.status).toBe(400);
    const notCost = await request(srv).put(`/api/opportunities/${op.id}/cost-study/selection`).send({ scope: '', current: { fileId: f.id, reidi: null } });
    expect(notCost.status).toBe(400);
    expect(notCost.body.message).toMatch(/não é uma planilha de custo/);
  });

  it('documentos da proposta: anexa, lista e retira; valida o corpo', async () => {
    const srv = app.getHttpServer();
    const op = (await request(srv).get('/api/opportunities')).body[0];
    const f = (await request(srv).get(`/api/opportunities/${op.id}/files`)).body[0];
    const url = `/api/opportunities/${op.id}/proposal-documents`;
    expect((await request(srv).post(url).send({ fileIds: [] })).status).toBe(400);
    expect((await request(srv).post(url).send({ fileIds: ['x'] })).status).toBe(400);
    const missing = await request(srv).post(url).send({ fileIds: ['999999'] });
    expect([missing.status, missing.body.message]).toEqual([404, 'Arquivo 999999 não encontrado']);

    const att = await request(srv).post(url).send({ fileIds: [f.id] });
    expect(att.status).toBe(201);
    expect(att.body).toMatchObject({ queued: 1, refused: [], results: [{ fileId: f.id, status: 'queued', queued: true, alreadyAttached: false }] });
    const list = (await request(srv).get(url)).body;
    expect(list.summary).toMatchObject({ attached: 1, queued: 1 });
    expect(list.documents[0]).toMatchObject({ fileId: f.id, name: 'ET.pdf', status: 'queued', origin: 'user' });
    expect((await request(srv).get('/api/opportunities')).body[0]).toMatchObject({ attached: 1, pending: 1, queued: 1, analysisStatus: 'analyzing' });

    expect((await request(srv).delete(`${url}/${f.id}`)).body).toEqual({ detached: true, cancelled: 1 });
    const again = await request(srv).delete(`${url}/${f.id}`);
    expect([again.status, again.body.message]).toEqual([404, 'O arquivo não está anexado à proposta.']);
    expect((await request(srv).get(url)).body.documents).toEqual([]);
  });

  it('planilha da proposta: sem modelos fornecidos, a escolha é recusada', async () => {
    const srv = app.getHttpServer();
    const op = (await request(srv).get('/api/opportunities')).body[0];
    expect((await request(srv).get('/api/cost-templates')).body).toMatchObject({ folder: expect.stringMatching(/planilhas$/), templates: [] });
    const wb = (await request(srv).get(`/api/opportunities/${op.id}/proposal-workbook`)).body;
    expect(wb.scopes).toEqual([{ scope: '', current: null, versions: 0, template: null }]);
    const r = await request(srv).put(`/api/opportunities/${op.id}/cost-template`).send({ scope: '', fileName: 'Modelo.xlsm' });
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/Nenhuma planilha-modelo foi fornecida/);
    expect((await request(srv).put(`/api/opportunities/${op.id}/cost-template`).send({ scope: '' })).status).toBe(400);
  });

  it('rotas com identificador inexistente devolvem 404', async () => {
    const srv = app.getHttpServer();
    expect((await request(srv).get('/api/opportunities/999999')).status).toBe(404);
    expect((await request(srv).get('/api/files/abc/content')).status).toBe(404);
    expect((await request(srv).post('/api/root-folders/999999/inventories')).status).toBe(404);
    expect((await request(srv).get('/api/tasks/999999')).status).toBe(404);
  });
});
