import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { APP_CONFIG, type AppConfig } from '../../../config/app-config.js';
import { Database } from '../../database/database.js';
import { NEW_TASK_CHANNEL, TASK_QUEUE, type TaskQueue } from '../application/task-queue.port.js';
import type { Task } from '../domain/task.js';

export type TaskHandler = (task: Task) => Promise<unknown>;

/**
 * Processo trabalhador: executa as tarefas dos tipos registrados, uma por vez.
 * Tarefas de tipos sem executor ficam na fila até uma mudança futura registrar o seu.
 */
@Injectable()
export class TaskWorker {
  private readonly log = new Logger('TaskWorker');
  private readonly handlers = new Map<string, TaskHandler>();
  private active = false;
  private wake: (() => void) | null = null;
  private listener: PoolClient | null = null;

  constructor(
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: Pick<AppConfig, 'queuePollIntervalMs'>,
  ) {}

  register(type: string, handler: TaskHandler): void {
    this.handlers.set(type, handler);
  }

  get types(): string[] {
    return [...this.handlers.keys()];
  }

  /** Executa a próxima tarefa disponível. Devolve falso se não havia tarefa. */
  async runNext(): Promise<boolean> {
    const task = await this.queue.claim(this.types);
    if (!task) return false;
    const handler = this.handlers.get(task.type)!;
    const start = Date.now();
    try {
      const result = await handler(task);
      await this.queue.complete(task.id, result);
      this.log.log(`tarefa ${task.id} (${task.type}) concluída em ${Date.now() - start} ms`);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const status = await this.queue.fail(task, message);
      this.log.error(`tarefa ${task.id} (${task.type}) falhou (${status}): ${message}`);
    }
    return true;
  }

  /** Laço principal: drena a fila e espera NOTIFY ou o intervalo. */
  async start(): Promise<void> {
    this.active = true;
    this.listener = await this.db.pool.connect();
    this.listener.on('notification', () => this.wake?.());
    await this.listener.query(`LISTEN ${NEW_TASK_CHANNEL}`);
    this.log.log(`trabalhador ativo; tipos: ${this.types.join(', ') || 'nenhum'}`);
    while (this.active) {
      try {
        while (this.active && (await this.runNext()));
      } catch (e) {
        this.log.error(`erro ao consultar a fila: ${(e as Error).message}`);
      }
      if (!this.active) break;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, this.config.queuePollIntervalMs);
        this.wake = () => { clearTimeout(timer); resolve(); };
      });
      this.wake = null;
    }
  }

  async stop(): Promise<void> {
    this.active = false;
    this.wake?.();
    if (this.listener) {
      await this.listener.query(`UNLISTEN ${NEW_TASK_CHANNEL}`).catch(() => undefined);
      this.listener.release();
      this.listener = null;
    }
  }
}
