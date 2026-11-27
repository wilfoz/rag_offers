import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Pool } from 'pg';

/** Pasta das migrações SQL, numeradas (0001_nome.sql), aplicadas em ordem e uma única vez. */
export const PASTA_MIGRACOES = path.resolve(import.meta.dirname, '..', '..', 'migrations');
const TRAVA = 4815162342; // chave do pg_advisory_lock: só um processo migra por vez

export async function migrar(pool: Pool, pasta = PASTA_MIGRACOES, log: (m: string) => void = console.log): Promise<string[]> {
  const c = await pool.connect();
  const aplicadas: string[] = [];
  try {
    await c.query('SELECT pg_advisory_lock($1)', [TRAVA]);
    await c.query(`CREATE TABLE IF NOT EXISTS migracao (
      nome text PRIMARY KEY,
      aplicada_em timestamptz NOT NULL DEFAULT now()
    )`);
    const feitas = new Set((await c.query<{ nome: string }>('SELECT nome FROM migracao')).rows.map((r) => r.nome));
    const arquivos = fs.readdirSync(pasta).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
    for (const f of arquivos) {
      if (feitas.has(f)) continue;
      const sql = fs.readFileSync(path.join(pasta, f), 'utf8');
      await c.query('BEGIN');
      try {
        await c.query(sql);
        await c.query('INSERT INTO migracao (nome) VALUES ($1)', [f]);
        await c.query('COMMIT');
      } catch (e) {
        await c.query('ROLLBACK');
        throw new Error(`Falha na migração ${f}: ${(e as Error).message}`);
      }
      aplicadas.push(f);
      log(`migração aplicada: ${f}`);
    }
  } finally {
    await c.query('SELECT pg_advisory_unlock($1)', [TRAVA]).catch(() => undefined);
    c.release();
  }
  return aplicadas;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Variável DATABASE_URL não definida');
  const pool = new Pool({ connectionString: url });
  migrar(pool)
    .then((a) => console.log(a.length ? `${a.length} migração(ões) aplicada(s)` : 'banco atualizado'))
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => pool.end());
}
