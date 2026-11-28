/** Configuração lida das variáveis de ambiente (ver .env.example na raiz). */
export interface Config {
  /** Conexão com o PostgreSQL. */
  databaseUrl: string;
  /** Porta HTTP da API. */
  porta: number;
  /** Intervalo máximo entre consultas do trabalhador à fila, em milissegundos. */
  intervaloFilaMs: number;
  /** Tempo após o qual uma tarefa em execução sem conclusão volta para a fila, em minutos. */
  prazoTarefaMin: number;
  /** Pasta dos templates e do Controle de Ofertas, montada como somente leitura. */
  pastaTemplates: string;
}

export const CONFIG = Symbol('CONFIG');

function inteiro(nome: string, valor: string | undefined, padrao: number): number {
  if (valor === undefined || valor === '') return padrao;
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Variável ${nome} inválida: ${valor}`);
  return n;
}

export function lerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Variável DATABASE_URL não definida');
  return {
    databaseUrl,
    porta: inteiro('API_PORT', env.API_PORT, 3000),
    intervaloFilaMs: inteiro('FILA_INTERVALO_MS', env.FILA_INTERVALO_MS, 5000),
    prazoTarefaMin: inteiro('FILA_PRAZO_MIN', env.FILA_PRAZO_MIN, 30),
    pastaTemplates: env.PASTA_TEMPLATES || '/dados/templates',
  };
}
