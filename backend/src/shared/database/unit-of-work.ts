import { Injectable } from '@nestjs/common';
import { Database, type SqlExecutor } from './database.js';

/** Contexto de uma transação, repassado às portas que gravam dentro dela. */
export type TransactionContext = SqlExecutor;

/** Executa um trabalho numa transação: tudo é gravado, ou nada. */
export interface UnitOfWork {
  run<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T>;
}

export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');

@Injectable()
export class PgUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Database) {}

  run<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return this.db.transaction((client) => work(client));
  }
}
