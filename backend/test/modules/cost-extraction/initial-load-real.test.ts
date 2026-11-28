// Conferência da carga inicial com o BASE/base.json real. Sem o arquivo, o teste é pulado.
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { LoadInitialBase } from '../../../src/modules/cost-extraction/application/load-initial-base.use-case.js';
import type { BaseFile } from '../../../src/modules/cost-extraction/domain/initial-load.js';
import { PgInitialLoadRepository } from '../../../src/modules/cost-extraction/infrastructure/pg-initial-load.repository.js';
import { Database } from '../../../src/shared/database/database.js';
import { noDatabase, resetTestDatabase, TEST_DATABASE_URL } from '../../support/test-app.js';

const FILE = process.env.BASE_JSON ?? path.resolve(import.meta.dirname, '..', '..', '..', '..', 'BASE', 'base.json');

describe.skipIf(noDatabase || !fs.existsSync(FILE))('carga inicial com o base.json de 10/11/2026', () => {
  let db: Database;
  afterAll(async () => { await db?.onModuleDestroy(); });

  it('grava 78 ofertas, 133 linhas, 78 histogramas, 124 registros de produção e 95 de solos, com origem base.json', async () => {
    await resetTestDatabase();
    db = new Database({ databaseUrl: TEST_DATABASE_URL! });
    const r = await new LoadInitialBase(new PgInitialLoadRepository(db)).execute(JSON.parse(fs.readFileSync(FILE, 'utf8')) as BaseFile);
    expect(r).toMatchObject({ offers: 78, lines: 133, histograms: 78, production: 124, soils: 95, withCalcError: 10, withoutOffer: [] });
    const byBlock = Object.fromEntries((await db.query<{ block: string; n: number }>(
      `SELECT block, count(*)::int AS n FROM initial_load_record WHERE source = 'base.json' GROUP BY block`)).rows.map((x) => [x.block, x.n]));
    expect(byBlock).toEqual({ ofertas: 78, linhas: 133, histogramas: 78, producao: 124, solos: 95 });
    expect((await db.query<{ n: number; err: number }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE base_calc_error)::int AS err FROM extraction WHERE source = 'base_json' AND file_name <> ''`)).rows[0])
      .toEqual({ n: 78, err: 10 });
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM initial_load_record WHERE block = 'producao' AND data ? 'fin'`)).rows[0].n).toBe(0);
  });
});
