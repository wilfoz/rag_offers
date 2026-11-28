// Conferência da carga inicial com o BASE/base.json real (tarefa 3.2). Sem o arquivo, o teste é pulado.
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/db.js';
import { carregarBase, type Base } from '../src/extracao/carga-base.js';
import { bancoLimpo, semBanco } from './banco.js';

const ARQ = process.env.BASE_JSON ?? path.resolve(import.meta.dirname, '..', '..', 'BASE', 'base.json');

describe.skipIf(semBanco || !fs.existsSync(ARQ))('carga inicial com o base.json de 10/11/2026', () => {
  let db: Db;
  afterAll(async () => { await db?.onModuleDestroy(); });

  it('grava 78 ofertas, 133 linhas, 78 histogramas, 124 registros de produção e 95 de solos, com origem base.json', async () => {
    db = await bancoLimpo();
    const base = JSON.parse(fs.readFileSync(ARQ, 'utf8')) as Base;
    const r = await carregarBase(db, base);
    expect(r).toMatchObject({ ofertas: 78, linhas: 133, histogramas: 78, producao: 124, solos: 95, comErroDeCalculo: 10, semOferta: [] });
    const porBloco = Object.fromEntries((await db.query<{ bloco: string; n: number }>(
      `SELECT bloco, count(*)::int AS n FROM carga_inicial_registro WHERE origem = 'base.json' GROUP BY bloco`)).rows.map((x) => [x.bloco, x.n]));
    expect(porBloco).toEqual({ ofertas: 78, linhas: 133, histogramas: 78, producao: 124, solos: 95 });
    const ext = (await db.query<{ n: number; erro: number }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE base_erro_calculo)::int AS erro FROM extracao WHERE origem = 'base.json' AND arquivo_nome <> ''`)).rows[0];
    expect(ext).toEqual({ n: 78, erro: 10 });
    const fin = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM carga_inicial_registro WHERE bloco = 'producao' AND dados ? 'fin'`)).rows[0].n;
    expect(fin).toBe(0);
  });
});
