-- Extensão de busca vetorial (usada a partir de add-document-ingestion) e fila de tarefas.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE task (
  id             bigserial PRIMARY KEY,
  type           text NOT NULL,
  payload        jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Evita duas tarefas ativas para o mesmo objeto (por exemplo, dois inventários da mesma pasta).
  key            text,
  status         text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  attempts       integer NOT NULL DEFAULT 0,
  max_attempts   integer NOT NULL DEFAULT 3,
  available_at   timestamptz NOT NULL DEFAULT now(),
  locked_until   timestamptz,
  started_at     timestamptz,
  finished_at    timestamptz,
  result         jsonb,
  error          text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX task_active_key ON task (key) WHERE key IS NOT NULL AND status IN ('pending', 'running');
CREATE INDEX task_next ON task (type, available_at, id) WHERE status IN ('pending', 'running');
