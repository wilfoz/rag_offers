import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { CONFIG, type Config } from '../config.js';
import { Db } from '../db/db.js';
import { CANAL_FILA, Fila, type Tarefa } from './fila.js';

export type ExecutorTarefa = (t: Tarefa) => Promise<unknown>;

/**
 * Processo trabalhador: executa as tarefas dos tipos registrados, uma por vez.
 * Tarefas de tipos sem executor ficam na fila até uma mudança futura registrar o seu.
 */
@Injectable()
export class Trabalhador {
  private readonly log = new Logger('Trabalhador');
  private readonly executores = new Map<string, ExecutorTarefa>();
  private ativo = false;
  private acordar: (() => void) | null = null;
  private ouvinte: PoolClient | null = null;

  constructor(
    private readonly fila: Fila,
    private readonly db: Db,
    @Inject(CONFIG) private readonly config: Pick<Config, 'intervaloFilaMs'>,
  ) {}

  registrar(tipo: string, fn: ExecutorTarefa): void {
    this.executores.set(tipo, fn);
  }

  get tipos(): string[] {
    return [...this.executores.keys()];
  }

  /** Executa a próxima tarefa disponível. Devolve falso se não havia tarefa. */
  async executarUma(): Promise<boolean> {
    const t = await this.fila.reservar(this.tipos);
    if (!t) return false;
    const fn = this.executores.get(t.tipo)!;
    const inicio = Date.now();
    try {
      const r = await fn(t);
      await this.fila.concluir(t.id, r);
      this.log.log(`tarefa ${t.id} (${t.tipo}) concluída em ${Date.now() - inicio} ms`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const s = await this.fila.falhar(t, msg);
      this.log.error(`tarefa ${t.id} (${t.tipo}) falhou (${s}): ${msg}`);
    }
    return true;
  }

  /** Laço principal: drena a fila e espera NOTIFY ou o intervalo. */
  async iniciar(): Promise<void> {
    this.ativo = true;
    this.ouvinte = await this.db.pool.connect();
    this.ouvinte.on('notification', () => this.acordar?.());
    await this.ouvinte.query(`LISTEN ${CANAL_FILA}`);
    this.log.log(`trabalhador ativo; tipos: ${this.tipos.join(', ') || 'nenhum'}`);
    while (this.ativo) {
      try {
        while (this.ativo && (await this.executarUma()));
      } catch (e) {
        this.log.error(`erro ao consultar a fila: ${(e as Error).message}`);
      }
      if (!this.ativo) break;
      await new Promise<void>((res) => {
        const t = setTimeout(res, this.config.intervaloFilaMs);
        this.acordar = () => { clearTimeout(t); res(); };
      });
      this.acordar = null;
    }
  }

  async parar(): Promise<void> {
    this.ativo = false;
    this.acordar?.();
    if (this.ouvinte) {
      await this.ouvinte.query(`UNLISTEN ${CANAL_FILA}`).catch(() => undefined);
      this.ouvinte.release();
      this.ouvinte = null;
    }
  }
}
