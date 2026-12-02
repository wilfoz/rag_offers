/** Configuração lida das variáveis de ambiente (ver .env.example na raiz). */
export interface AppConfig {
  /** Conexão com o PostgreSQL. */
  databaseUrl: string;
  /** Porta HTTP da API. */
  port: number;
  /** Intervalo máximo entre consultas do trabalhador à fila, em milissegundos. */
  queuePollIntervalMs: number;
  /** Tempo após o qual uma tarefa em execução sem conclusão volta para a fila, em minutos. */
  queueLockTimeoutMin: number;
  /** Pasta dos templates e do Controle de Ofertas, montada como somente leitura. */
  templatesDir: string;
  /** Pasta de propostas montada (somente leitura): raiz da navegação para registrar pastas. */
  proposalsDir: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

function positiveInteger(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Variável ${name} inválida: ${value}`);
  return n;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Variável DATABASE_URL não definida');
  return {
    databaseUrl,
    port: positiveInteger('API_PORT', env.API_PORT, 3000),
    queuePollIntervalMs: positiveInteger('QUEUE_POLL_INTERVAL_MS', env.QUEUE_POLL_INTERVAL_MS, 5000),
    queueLockTimeoutMin: positiveInteger('QUEUE_LOCK_TIMEOUT_MIN', env.QUEUE_LOCK_TIMEOUT_MIN, 30),
    templatesDir: env.TEMPLATES_DIR || '/data/templates',
    proposalsDir: env.PROPOSALS_DIR || '/data/proposals',
  };
}
