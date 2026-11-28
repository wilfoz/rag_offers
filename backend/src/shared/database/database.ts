import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';

/** Executa SQL: o pool ou uma conexão dentro de uma transação. */
export interface SqlExecutor {
  query<R extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
}

@Injectable()
export class Database implements OnModuleDestroy, SqlExecutor {
  readonly pool: Pool;

  constructor(@Inject(APP_CONFIG) config: Pick<AppConfig, 'databaseUrl'>) {
    this.pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
  }

  query<R extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]) {
    return this.pool.query<R>(sql, params as unknown[]);
  }

  /** Executa fn numa transação; desfaz tudo se fn lançar erro. */
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}

/** Insere linhas numa só instrução (jsonb_to_recordset), em lotes. `columns` dá o nome e o tipo SQL de cada campo. */
export async function insertRows(db: SqlExecutor, table: string, columns: Record<string, string>, rows: Record<string, unknown>[], batch = 2000): Promise<void> {
  const names = Object.keys(columns);
  for (let i = 0; i < rows.length; i += batch) {
    await db.query(
      `INSERT INTO ${table} (${names.join(', ')})
       SELECT ${names.join(', ')} FROM jsonb_to_recordset($1::jsonb) AS x(${names.map((n) => `${n} ${columns[n]}`).join(', ')})`,
      [JSON.stringify(rows.slice(i, i + batch))],
    );
  }
}
