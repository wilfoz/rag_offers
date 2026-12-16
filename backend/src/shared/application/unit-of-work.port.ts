declare const transactionContext: unique symbol;

/**
 * Contexto de uma transação, repassado às portas que gravam dentro dela. É opaco: a aplicação só o repassa, sem saber
 * o que ele contém; a infraestrutura o abre.
 */
export type TransactionContext = { readonly [transactionContext]: true };

/** Executa um trabalho numa transação: tudo é gravado, ou nada. */
export interface UnitOfWork {
  run<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T>;
}

export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');
