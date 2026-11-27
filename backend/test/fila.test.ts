import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/db.js';
import { Fila } from '../src/fila/fila.js';
import { Trabalhador } from '../src/fila/trabalhador.js';
import { bancoLimpo, semBanco } from './banco.js';

describe.skipIf(semBanco)('fila de tarefas no PostgreSQL', () => {
  let db: Db;
  let fila: Fila;
  beforeAll(async () => { db = await bancoLimpo(); fila = new Fila(db, { prazoTarefaMin: 30 }); });
  beforeEach(async () => { await db.query('TRUNCATE tarefa RESTART IDENTITY CASCADE'); });
  afterAll(async () => { await db?.onModuleDestroy(); });

  it('não cria segunda tarefa ativa com a mesma chave', async () => {
    const a = await fila.enfileirar('x', { n: 1 }, { chave: 'k' });
    const b = await fila.enfileirar('x', { n: 2 }, { chave: 'k' });
    expect(a.criada).toBe(true);
    expect(b.criada).toBe(false);
    expect(b.tarefa.id).toBe(a.tarefa.id);
    await fila.concluir(a.tarefa.id, null);
    expect((await fila.enfileirar('x', { n: 3 }, { chave: 'k' })).criada).toBe(true);
  });

  it('reserva só tipos com executor e na ordem de chegada', async () => {
    await fila.enfileirar('sem_executor', {});
    const t1 = (await fila.enfileirar('x', { n: 1 })).tarefa;
    await fila.enfileirar('x', { n: 2 });
    const r = await fila.reservar(['x']);
    expect(r?.id).toBe(t1.id);
    expect(r?.situacao).toBe('em_execucao');
    expect(r?.tentativas).toBe(1);
    expect((await fila.reservar(['x']))?.carga).toEqual({ n: 2 });
    expect(await fila.reservar(['x'])).toBeNull();
  });

  it('falha volta para a fila até esgotar as tentativas', async () => {
    const t = (await fila.enfileirar('x', {}, { maxTentativas: 2 })).tarefa;
    const r1 = (await fila.reservar(['x']))!;
    expect(await fila.falhar(r1, 'erro 1')).toBe('pendente');
    await db.query('UPDATE tarefa SET disponivel_em = now() WHERE id = $1', [t.id]);
    const r2 = (await fila.reservar(['x']))!;
    expect(r2.tentativas).toBe(2);
    expect(await fila.falhar(r2, 'erro 2')).toBe('falhou');
    expect((await fila.obter(t.id))?.erro).toBe('erro 2');
  });

  it('retoma tarefa em execução cujo prazo venceu', async () => {
    const t = (await fila.enfileirar('x', {})).tarefa;
    await fila.reservar(['x']);
    expect(await fila.reservar(['x'])).toBeNull();
    await db.query(`UPDATE tarefa SET bloqueada_ate = now() - interval '1 minute' WHERE id = $1`, [t.id]);
    expect((await fila.reservar(['x']))?.id).toBe(t.id);
  });

  it('trabalhador executa, conclui e registra falhas', async () => {
    const trab = new Trabalhador(fila, db, { intervaloFilaMs: 50 });
    trab.registrar('ok', async (t) => ({ dobro: (t.carga.n as number) * 2 }));
    trab.registrar('erro', async () => { throw new Error('quebrou'); });
    const ok = (await fila.enfileirar('ok', { n: 21 })).tarefa;
    const er = (await fila.enfileirar('erro', {}, { maxTentativas: 1 })).tarefa;
    expect(await trab.executarUma()).toBe(true);
    expect(await trab.executarUma()).toBe(true);
    expect(await trab.executarUma()).toBe(false);
    expect(await fila.obter(ok.id)).toMatchObject({ situacao: 'concluida', resultado: { dobro: 42 } });
    expect(await fila.obter(er.id)).toMatchObject({ situacao: 'falhou', erro: 'quebrou' });
  });

  it('trabalhador acorda com NOTIFY', async () => {
    const trab = new Trabalhador(fila, db, { intervaloFilaMs: 60_000 });
    let feito!: () => void;
    const pronto = new Promise<void>((r) => { feito = r; });
    trab.registrar('ok', async () => { feito(); return null; });
    const laco = trab.iniciar();
    await new Promise((r) => setTimeout(r, 200));
    const inicio = Date.now();
    await fila.enfileirar('ok', {});
    await pronto;
    expect(Date.now() - inicio).toBeLessThan(5000);
    await trab.parar();
    await laco;
  });
});
