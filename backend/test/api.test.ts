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
    const { module } = await createTestModule();
    app = configureHttpApp(module.createNestApplication());
    await app.init();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-api-'));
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
    expect(ops.body[0]).toMatchObject({ code: '2026-050', client: 'ENGIE', files: 1, analysisStatus: 'not_analyzed' });

    const files = await request(srv).get(`/api/opportunities/${ops.body[0].id}/files`);
    expect(files.body[0]).toMatchObject({ name: 'ET.pdf', section: 'Documentos do Cliente', state: 'new', analysisStatus: 'pending' });

    const content = await request(srv).get(`/api/files/${files.body[0].id}/content`);
    expect(content.status).toBe(200);
    expect(content.headers['content-type']).toBe('application/pdf');
    expect(content.body.toString()).toBe('pdf');

    const folders = await request(srv).get('/api/root-folders');
    expect(folders.body[0]).toMatchObject({ path: root, opportunities: 1, lastTask: { type: 'inventory_root_folder' } });
    expect(folders.body[0].lastInventory).toMatchObject({ added: 1, queued: 1 });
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

  it('rotas com identificador inexistente devolvem 404', async () => {
    const srv = app.getHttpServer();
    expect((await request(srv).get('/api/opportunities/999999')).status).toBe(404);
    expect((await request(srv).get('/api/files/abc/content')).status).toBe(404);
    expect((await request(srv).post('/api/root-folders/999999/inventories')).status).toBe(404);
    expect((await request(srv).get('/api/tasks/999999')).status).toBe(404);
  });
});
