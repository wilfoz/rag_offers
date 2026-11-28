import type { SqlExecutor } from '../../database/database.js';
import type { Task, TaskStatus } from '../domain/task.js';

export interface EnqueueOptions {
  /** Impede uma segunda tarefa ativa (pendente ou em execução) com a mesma chave. */
  key?: string;
  maxAttempts?: number;
}

/** Fila de tarefas longas. O executor opcional permite enfileirar dentro de uma transação do chamador. */
export interface TaskQueue {
  /** Põe uma tarefa na fila. Com chave já ativa, não cria outra e devolve a existente com `created: false`. */
  enqueue<P extends object>(type: string, payload: P, options?: EnqueueOptions, executor?: SqlExecutor): Promise<{ task: Task<P>; created: boolean }>;
  /** Várias tarefas do mesmo tipo numa só instrução; chaves ativas são ignoradas. Devolve quantas foram criadas. */
  enqueueMany(type: string, items: { payload: object; key: string }[], executor?: SqlExecutor): Promise<number>;
  /** Reserva a próxima tarefa de um dos tipos; retoma tarefas em execução cujo prazo venceu. */
  claim(types: string[]): Promise<Task | null>;
  complete(id: string, result: unknown): Promise<void>;
  /** Registra a falha; volta para a fila com espera crescente enquanto houver tentativas. */
  fail(task: Pick<Task, 'id' | 'attempts' | 'maxAttempts'>, error: string): Promise<TaskStatus>;
  /** Cancela tarefas pendentes com as chaves dadas. */
  cancelPending(keys: string[], executor?: SqlExecutor): Promise<number>;
  get(id: string): Promise<Task | null>;
  /** Última tarefa com a chave dada (de qualquer situação). */
  lastByKey(key: string): Promise<Task | null>;
}

export const TASK_QUEUE = Symbol('TASK_QUEUE');

/** Canal do LISTEN/NOTIFY que acorda o trabalhador quando entra tarefa nova. */
export const NEW_TASK_CHANNEL = 'new_task';
