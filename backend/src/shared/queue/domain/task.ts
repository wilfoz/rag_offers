export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/** Tarefa longa guardada na fila (inventário, extração…). */
export interface Task<P = Record<string, unknown>> {
  id: string;
  type: string;
  payload: P;
  key: string | null;
  status: TaskStatus;
  attempts: number;
  maxAttempts: number;
  availableAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  result: unknown;
  error: string | null;
  createdAt: Date;
}

/** Resumo de tarefa devolvido pela API. */
export type TaskSummary = Pick<Task, 'id' | 'type' | 'status' | 'attempts' | 'error' | 'createdAt' | 'startedAt'>;

export const summarizeTask = (t: Task): TaskSummary =>
  ({ id: t.id, type: t.type, status: t.status, attempts: t.attempts, error: t.error, createdAt: t.createdAt, startedAt: t.startedAt });

/** Espera antes de uma nova tentativa: 30 s, 60 s, 120 s… */
export const retryDelaySeconds = (attempts: number): number => 30 * 2 ** Math.max(0, attempts - 1);
