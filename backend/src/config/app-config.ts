import path from 'node:path';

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
  /** Pasta dos templates e do Controle de Ofertas (TEMPLATES_DIR), lida sem alterar. */
  templatesDir: string;
  /** Pasta de destino dos arquivos gerados (OUTPUT_DIR); a única em que o sistema escreve. */
  outputDir: string;
  /** Locais de partida da navegação (BROWSE_ROOTS, separados por ";"); vazio usa as unidades do computador. */
  browseRoots: string[];
  /** Endereço em que a API escuta (API_HOST). */
  apiHost: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

/** Caminho absoluto a partir da pasta atual, com a letra da unidade em maiúscula (como o Windows mostra). */
const absolute = (p: string) => path.resolve(p).replace(/^[a-z]:/, (d) => d.toUpperCase());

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
    templatesDir: absolute(env.TEMPLATES_DIR || './templates'),
    outputDir: absolute(env.OUTPUT_DIR || './data/saida'),
    browseRoots: (env.BROWSE_ROOTS ?? '').split(';').map((p) => p.trim()).filter(Boolean).map(absolute),
    apiHost: env.API_HOST?.trim() || '0.0.0.0',
  };
}
