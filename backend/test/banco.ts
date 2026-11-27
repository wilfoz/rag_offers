/** Banco de teste: recriado do zero (esquema public) e migrado. Requer TEST_DATABASE_URL. */
import pg from 'pg';
import { Db } from '../src/db/db.js';
import { migrar } from '../src/db/migrar.js';

export const URL_TESTE = process.env.TEST_DATABASE_URL;
export const semBanco = !URL_TESTE;
if (semBanco) console.warn('⚠ TEST_DATABASE_URL ausente: testes com banco pulados (ver .env.example).');

export async function bancoLimpo(): Promise<Db> {
  const url = new URL(URL_TESTE!);
  const nome = url.pathname.slice(1);
  if (!/^[a-z0-9_]*teste[a-z0-9_]*$/.test(nome)) throw new Error(`O banco de teste deve ter "teste" no nome: ${nome}`);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).toString() });
  await admin.connect();
  const existe = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [nome]);
  if (!existe.rowCount) {
    await admin.query(`CREATE DATABASE ${nome}`).catch((e: { code?: string }) => {
      if (e.code !== '42P04' && e.code !== '23505') throw e; // criado ao mesmo tempo por outro arquivo de teste
    });
  }
  await admin.end();
  const db = new Db({ databaseUrl: URL_TESTE! });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrar(db.pool, undefined, () => undefined);
  return db;
}
