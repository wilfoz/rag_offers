import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configurarApp } from '../src/app.js';
import { AppModule } from '../src/app.module.js';
import { CONFIG, lerConfig } from '../src/config.js';
import type { Db } from '../src/db/db.js';
import { bancoLimpo, semBanco, URL_TESTE } from './banco.js';

describe.skipIf(semBanco)('rotas da API', () => {
  let app: INestApplication;
  let db: Db;
  let raiz: string;

  beforeAll(async () => {
    db = await bancoLimpo();
    await db.onModuleDestroy();
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIG).useValue(lerConfig({ DATABASE_URL: URL_TESTE }))
      .compile();
    app = configurarApp(mod.createNestApplication());
    await app.init();
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-api-'));
    fs.mkdirSync(path.join(raiz, '2026-050 - LT - ENGIE - Asa Branca', '1- Documentos do Cliente'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '2026-050 - LT - ENGIE - Asa Branca', '1- Documentos do Cliente', 'ET.pdf'), 'pdf');
  });

  afterAll(async () => {
    await app?.close();
    if (raiz) fs.rmSync(raiz, { recursive: true, force: true });
  });

  it('POST /api/pastas recusa caminho inexistente com o motivo', async () => {
    const r = await request(app.getHttpServer()).post('/api/pastas').send({ caminho: path.join(raiz, 'nada') });
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/não existe/);
  });

  it('POST /api/pastas valida o corpo', async () => {
    const r = await request(app.getHttpServer()).post('/api/pastas').send({});
    expect(r.status).toBe(400);
  });

  it('registra, inventaria e lista; abre o arquivo original', async () => {
    const srv = app.getHttpServer();
    const reg = await request(srv).post('/api/pastas').send({ caminho: raiz });
    expect(reg.status).toBe(201);
    expect(reg.body.tarefa.tipo).toBe('inventariar_pasta');
    // Executa o inventário como o trabalhador faria.
    const { InventarioService } = await import('../src/inventario/inventario.service.js');
    await app.get(InventarioService).executar(reg.body.pasta.id, reg.body.tarefa.id);

    const ops = await request(srv).get('/api/oportunidades');
    expect(ops.status).toBe(200);
    expect(ops.body).toHaveLength(1);
    expect(ops.body[0]).toMatchObject({ codigo: '2026-050', cliente: 'ENGIE', arquivos: 1 });

    const arqs = await request(srv).get(`/api/oportunidades/${ops.body[0].id}/arquivos`);
    expect(arqs.body[0]).toMatchObject({ nome: 'ET.pdf', secao: 'Documentos do Cliente', estado: 'novo' });

    const conteudo = await request(srv).get(`/api/arquivos/${arqs.body[0].id}/conteudo`);
    expect(conteudo.status).toBe(200);
    expect(conteudo.headers['content-type']).toBe('application/pdf');
    expect(conteudo.body.toString()).toBe('pdf');

    const pastas = await request(srv).get('/api/pastas');
    expect(pastas.body[0]).toMatchObject({ caminho: raiz, oportunidades: 1 });
    expect(pastas.body[0].ultimo_inventario).toMatchObject({ novos: 1, encaminhados: 1 });
  });

  it('PUT vigente valida o corpo e o arquivo', async () => {
    const srv = app.getHttpServer();
    const op = (await request(srv).get('/api/oportunidades')).body[0];
    const arq = (await request(srv).get(`/api/oportunidades/${op.id}/arquivos`)).body[0];
    const invalido = await request(srv).put(`/api/oportunidades/${op.id}/estudo-custo/vigente`).send({ escopo: '', vigente: { arquivoId: 'x' } });
    expect(invalido.status).toBe(400);
    const naoCusto = await request(srv).put(`/api/oportunidades/${op.id}/estudo-custo/vigente`).send({ escopo: '', vigente: { arquivoId: arq.id, reidi: null } });
    expect(naoCusto.status).toBe(400);
    expect(naoCusto.body.message).toMatch(/não é uma planilha de custo/);
  });

  it('rotas com identificador inexistente devolvem 404', async () => {
    const srv = app.getHttpServer();
    expect((await request(srv).get('/api/oportunidades/999999')).status).toBe(404);
    expect((await request(srv).get('/api/arquivos/abc/conteudo')).status).toBe(404);
    expect((await request(srv).post('/api/pastas/999999/inventarios')).status).toBe(404);
  });
});
