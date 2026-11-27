import { Inject, Injectable } from '@nestjs/common';
import { CONFIG, type Config } from '../config.js';
import { Db, type Executor } from '../db/db.js';

export type SituacaoTarefa = 'pendente' | 'em_execucao' | 'concluida' | 'falhou' | 'cancelada';

export interface Tarefa<C = Record<string, unknown>> {
  id: string;
  tipo: string;
  carga: C;
  chave: string | null;
  situacao: SituacaoTarefa;
  tentativas: number;
  max_tentativas: number;
  erro: string | null;
}

export interface OpcoesEnfileirar {
  /** Impede uma segunda tarefa ativa (pendente ou em execução) com a mesma chave. */
  chave?: string;
  maxTentativas?: number;
}

/** Canal do LISTEN/NOTIFY que acorda o trabalhador quando entra tarefa nova. */
export const CANAL_FILA = 'tarefa_nova';

/** Fila de tarefas longas guardada no próprio PostgreSQL (FOR UPDATE SKIP LOCKED). */
@Injectable()
export class Fila {
  constructor(
    private readonly db: Db,
    @Inject(CONFIG) private readonly config: Pick<Config, 'prazoTarefaMin'>,
  ) {}

  /**
   * Põe uma tarefa na fila. Com chave já ativa, não cria outra e devolve a existente
   * com `criada: false`.
   */
  async enfileirar<C extends object>(tipo: string, carga: C, op: OpcoesEnfileirar = {}, ex: Executor = this.db): Promise<{ tarefa: Tarefa<C>; criada: boolean }> {
    const ins = await ex.query<Tarefa<C>>(
      `INSERT INTO tarefa (tipo, carga, chave, max_tentativas) VALUES ($1, $2, $3, $4)
       ON CONFLICT (chave) WHERE chave IS NOT NULL AND situacao IN ('pendente', 'em_execucao') DO NOTHING
       RETURNING *`,
      [tipo, JSON.stringify(carga), op.chave ?? null, op.maxTentativas ?? 3],
    );
    if (ins.rows[0]) {
      await ex.query('SELECT pg_notify($1, $2)', [CANAL_FILA, tipo]);
      return { tarefa: ins.rows[0], criada: true };
    }
    const atual = await ex.query<Tarefa<C>>(
      `SELECT * FROM tarefa WHERE chave = $1 AND situacao IN ('pendente', 'em_execucao')`, [op.chave],
    );
    return { tarefa: atual.rows[0], criada: false };
  }

  /**
   * Reserva a próxima tarefa de um dos tipos dados. Também retoma tarefas em execução
   * cujo prazo venceu (trabalhador interrompido).
   */
  async reservar(tipos: string[]): Promise<Tarefa | null> {
    if (!tipos.length) return null;
    const r = await this.db.query<Tarefa>(
      `UPDATE tarefa SET situacao = 'em_execucao', tentativas = tentativas + 1, iniciada_em = now(),
              bloqueada_ate = now() + make_interval(mins => $2::int), erro = NULL
       WHERE id = (
         SELECT id FROM tarefa
         WHERE tipo = ANY($1::text[]) AND disponivel_em <= now()
           AND (situacao = 'pendente' OR (situacao = 'em_execucao' AND bloqueada_ate < now()))
         ORDER BY disponivel_em, id
         FOR UPDATE SKIP LOCKED
         LIMIT 1)
       RETURNING *`,
      [tipos, this.config.prazoTarefaMin],
    );
    return r.rows[0] ?? null;
  }

  async concluir(id: string, resultado: unknown): Promise<void> {
    await this.db.query(
      `UPDATE tarefa SET situacao = 'concluida', concluida_em = now(), bloqueada_ate = NULL, resultado = $2 WHERE id = $1`,
      [id, JSON.stringify(resultado ?? null)],
    );
  }

  /** Registra a falha; volta para a fila com espera crescente enquanto houver tentativas. */
  async falhar(t: Pick<Tarefa, 'id' | 'tentativas' | 'max_tentativas'>, erro: string): Promise<SituacaoTarefa> {
    const definitiva = t.tentativas >= t.max_tentativas;
    const situacao: SituacaoTarefa = definitiva ? 'falhou' : 'pendente';
    await this.db.query(
      `UPDATE tarefa SET situacao = $2, erro = $3, bloqueada_ate = NULL,
              concluida_em = CASE WHEN $2 = 'falhou' THEN now() END,
              disponivel_em = now() + make_interval(secs => $4::int)
       WHERE id = $1`,
      [t.id, situacao, erro, definitiva ? 0 : 30 * 2 ** (t.tentativas - 1)],
    );
    return situacao;
  }

  /**
   * Põe várias tarefas do mesmo tipo na fila numa só instrução; itens cuja chave já está ativa
   * são ignorados. Devolve quantas foram criadas.
   */
  async enfileirarLote(tipo: string, itens: { carga: object; chave: string }[], ex: Executor = this.db): Promise<number> {
    if (!itens.length) return 0;
    const r = await ex.query(
      `INSERT INTO tarefa (tipo, carga, chave)
       SELECT $1, c::jsonb, k FROM unnest($2::text[], $3::text[]) AS t(c, k)
       ON CONFLICT (chave) WHERE chave IS NOT NULL AND situacao IN ('pendente', 'em_execucao') DO NOTHING`,
      [tipo, itens.map((i) => JSON.stringify(i.carga)), itens.map((i) => i.chave)],
    );
    const n = r.rowCount ?? 0;
    if (n) await ex.query('SELECT pg_notify($1, $2)', [CANAL_FILA, tipo]);
    return n;
  }

  async obter(id: string): Promise<Tarefa | null> {
    const r = await this.db.query<Tarefa>('SELECT * FROM tarefa WHERE id = $1', [id]);
    return r.rows[0] ?? null;
  }

  /** Cancela tarefas pendentes com a chave dada (por exemplo, a análise de um arquivo removido). */
  async cancelarPendentes(chaves: string[], ex: Executor = this.db): Promise<number> {
    if (!chaves.length) return 0;
    const r = await ex.query(
      `UPDATE tarefa SET situacao = 'cancelada', concluida_em = now() WHERE chave = ANY($1::text[]) AND situacao = 'pendente'`,
      [chaves],
    );
    return r.rowCount ?? 0;
  }
}
