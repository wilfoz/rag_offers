import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TestingModule } from '@nestjs/testing';
import type { Database } from '../../../src/shared/database/database.js';
import { TASK_QUEUE, type TaskQueue } from '../../../src/shared/queue/application/task-queue.port.js';
import { TaskWorker } from '../../../src/shared/queue/infrastructure/task-worker.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

describe.skipIf(noDatabase)('fila de tarefas no PostgreSQL', () => {
  let module: TestingModule;
  let db: Database;
  let queue: TaskQueue;
  beforeAll(async () => {
    await resetTestDatabase();
    ({ module, db } = await createTestModule());
    queue = module.get(TASK_QUEUE);
  });
  beforeEach(async () => { await db.query('TRUNCATE task RESTART IDENTITY CASCADE'); });
  afterAll(async () => { await module?.close(); });

  it('não cria segunda tarefa ativa com a mesma chave', async () => {
    const a = await queue.enqueue('x', { n: 1 }, { key: 'k' });
    const b = await queue.enqueue('x', { n: 2 }, { key: 'k' });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.task.id).toBe(a.task.id);
    await queue.complete(a.task.id, null);
    expect((await queue.enqueue('x', { n: 3 }, { key: 'k' })).created).toBe(true);
  });

  it('reserva só tipos com executor e na ordem de chegada', async () => {
    await queue.enqueue('no_handler', {});
    const t1 = (await queue.enqueue('x', { n: 1 })).task;
    await queue.enqueue('x', { n: 2 });
    const r = await queue.claim(['x']);
    expect(r?.id).toBe(t1.id);
    expect(r?.status).toBe('running');
    expect(r?.attempts).toBe(1);
    expect((await queue.claim(['x']))?.payload).toEqual({ n: 2 });
    expect(await queue.claim(['x'])).toBeNull();
  });

  it('falha volta para a fila até esgotar as tentativas', async () => {
    const t = (await queue.enqueue('x', {}, { maxAttempts: 2 })).task;
    const r1 = (await queue.claim(['x']))!;
    expect(await queue.fail(r1, 'erro 1')).toBe('pending');
    await db.query('UPDATE task SET available_at = now() WHERE id = $1', [t.id]);
    const r2 = (await queue.claim(['x']))!;
    expect(r2.attempts).toBe(2);
    expect(await queue.fail(r2, 'erro 2')).toBe('failed');
    expect((await queue.get(t.id))?.error).toBe('erro 2');
  });

  it('retoma tarefa em execução cujo prazo venceu', async () => {
    const t = (await queue.enqueue('x', {})).task;
    await queue.claim(['x']);
    expect(await queue.claim(['x'])).toBeNull();
    await db.query(`UPDATE task SET locked_until = now() - interval '1 minute' WHERE id = $1`, [t.id]);
    expect((await queue.claim(['x']))?.id).toBe(t.id);
  });

  it('trabalhador executa, conclui e registra falhas', async () => {
    const worker = new TaskWorker(queue, db, { queuePollIntervalMs: 50 });
    worker.register('ok', async (t) => ({ double: (t.payload.n as number) * 2 }));
    worker.register('error', async () => { throw new Error('quebrou'); });
    const ok = (await queue.enqueue('ok', { n: 21 })).task;
    const er = (await queue.enqueue('error', {}, { maxAttempts: 1 })).task;
    expect(await worker.runNext()).toBe(true);
    expect(await worker.runNext()).toBe(true);
    expect(await worker.runNext()).toBe(false);
    expect(await queue.get(ok.id)).toMatchObject({ status: 'completed', result: { double: 42 } });
    expect(await queue.get(er.id)).toMatchObject({ status: 'failed', error: 'quebrou' });
  });

  it('trabalhador acorda com NOTIFY', async () => {
    const worker = new TaskWorker(queue, db, { queuePollIntervalMs: 60_000 });
    let done!: () => void;
    const ready = new Promise<void>((r) => { done = r; });
    worker.register('ok', async () => { done(); return null; });
    const loop = worker.start();
    await new Promise((r) => setTimeout(r, 200));
    const start = Date.now();
    await queue.enqueue('ok', {});
    await ready;
    expect(Date.now() - start).toBeLessThan(5000);
    await worker.stop();
    await loop;
  });
});
