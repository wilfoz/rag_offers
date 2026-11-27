-- Extensão de busca vetorial (usada a partir de add-document-ingestion) e fila de tarefas.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE tarefa (
  id             bigserial PRIMARY KEY,
  tipo           text NOT NULL,
  carga          jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Evita duas tarefas ativas para o mesmo objeto (por exemplo, dois inventários da mesma pasta).
  chave          text,
  situacao       text NOT NULL DEFAULT 'pendente'
                 CHECK (situacao IN ('pendente', 'em_execucao', 'concluida', 'falhou', 'cancelada')),
  tentativas     integer NOT NULL DEFAULT 0,
  max_tentativas integer NOT NULL DEFAULT 3,
  disponivel_em  timestamptz NOT NULL DEFAULT now(),
  bloqueada_ate  timestamptz,
  iniciada_em    timestamptz,
  concluida_em   timestamptz,
  resultado      jsonb,
  erro           text,
  criada_em      timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX tarefa_chave_ativa ON tarefa (chave) WHERE chave IS NOT NULL AND situacao IN ('pendente', 'em_execucao');
CREATE INDEX tarefa_proxima ON tarefa (tipo, disponivel_em, id) WHERE situacao IN ('pendente', 'em_execucao');
