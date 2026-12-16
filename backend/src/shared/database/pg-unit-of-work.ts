import { Injectable } from '@nestjs/common';
import type { TransactionContext, UnitOfWork } from '../application/unit-of-work.port.js';
import { Database, type SqlExecutor } from './database.js';

/** Abre o contexto de transação entregue pelo PgUnitOfWork: o cliente do banco da transação. */
export const sqlOf = (tx: TransactionContext): SqlExecutor => tx as unknown as SqlExecutor;

@Injectable()
export class PgUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Database) {}

  run<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return this.db.transaction((client) => work(client as unknown as TransactionContext));
  }
}
