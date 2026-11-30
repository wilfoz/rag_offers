/** Banco de teste recriado do zero (esquema public) e migrado, e a aplicação montada sobre ele. Requer TEST_DATABASE_URL. */
import pg from 'pg';
import { Test, type TestingModule, type TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { APP_CONFIG, readConfig } from '../../src/config/app-config.js';
import { Database } from '../../src/shared/database/database.js';
import { migrate } from '../../src/shared/database/migrate.js';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
export const noDatabase = !TEST_DATABASE_URL;
if (noDatabase) console.warn('⚠ TEST_DATABASE_URL ausente: testes com banco pulados (ver .env.example).');

export async function resetTestDatabase(): Promise<void> {
  const url = new URL(TEST_DATABASE_URL!);
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]*(teste|test)[a-z0-9_]*$/.test(name)) throw new Error(`O banco de teste deve ter "test" no nome: ${name}`);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).toString() });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!exists.rowCount) {
    await admin.query(`CREATE DATABASE ${name}`).catch((e: { code?: string }) => {
      if (e.code !== '42P04' && e.code !== '23505') throw e; // criado ao mesmo tempo por outro arquivo de teste
    });
  }
  await admin.end();
  const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate(pool, undefined, () => undefined);
  } finally {
    await pool.end();
  }
}

/**
 * Módulo da aplicação sobre o banco de teste; `env` completa as variáveis (por exemplo TEMPLATES_DIR) e `override`
 * troca provedores (por exemplo a camada de modelos por uma falsa).
 */
export async function createTestModule(env: NodeJS.ProcessEnv = {}, override: (b: TestingModuleBuilder) => TestingModuleBuilder = (b) => b): Promise<{ module: TestingModule; db: Database }> {
  const module = await override(Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(readConfig({ DATABASE_URL: TEST_DATABASE_URL, ...env })))
    .compile();
  await module.init();
  return { module, db: module.get(Database) };
}
