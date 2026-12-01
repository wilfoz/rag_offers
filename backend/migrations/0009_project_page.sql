-- Página do projeto e histórico climático (add-project-page).

-- Traçados usados no clima, por oportunidade e escopo: sugestão do sistema confirmada pelo orçamentista.
CREATE TABLE climate_route_selection (
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  document_ids    bigint[] NOT NULL,
  confirmed_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, scope)
);

-- Histórico mensal consultado por ponto (arredondado a 4 casas) e período; o mesmo ponto e período não é consultado de novo.
CREATE TABLE climate_history (
  id              bigserial PRIMARY KEY,
  provider        text NOT NULL,
  latitude        double precision NOT NULL,
  longitude       double precision NOT NULL,
  -- Ponto da grade devolvido pela API.
  grid_latitude   double precision,
  grid_longitude  double precision,
  elevation       double precision,
  start_date      date NOT NULL,
  end_date        date NOT NULL,
  -- [{month, rainMm, gustMs, years}]
  monthly         jsonb NOT NULL,
  fetched_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, latitude, longitude, start_date, end_date)
);

-- Ponto consultado por oportunidade, escopo e origem (traçado ou municípios), com o último histórico obtido.
CREATE TABLE climate_point (
  id              bigserial PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  origin          text NOT NULL CHECK (origin IN ('route', 'municipalities')),
  document_id     bigint REFERENCES document(id) ON DELETE CASCADE,
  label           text NOT NULL,
  latitude        double precision NOT NULL,
  longitude       double precision NOT NULL,
  axis_name       text,
  axis_length_km  double precision,
  municipalities  jsonb,
  history_id      bigint REFERENCES climate_history(id) ON DELETE SET NULL,
  -- Distância do ponto da grade ao eixo (nula sem traçado).
  distance_km     double precision,
  attempted_at    timestamptz,
  error           text
);
CREATE UNIQUE INDEX climate_point_key ON climate_point (opportunity_id, scope, origin, (coalesce(document_id, 0)));

-- Chamadas à API de clima por dia, para respeitar o limite do plano.
CREATE TABLE climate_api_call (
  day    date PRIMARY KEY,
  calls  integer NOT NULL DEFAULT 0
);

-- Preenchimento dos campos da página pelos documentos do cliente (tarefa fill_project_fields).
CREATE TABLE project_field_run (
  id              bigserial PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  task_id         bigint REFERENCES task(id) ON DELETE SET NULL,
  status          text NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  fields          integer NOT NULL DEFAULT 0,
  found           integer NOT NULL DEFAULT 0,
  rejected        integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  started_at      timestamptz,
  finished_at     timestamptz,
  error           text
);
CREATE INDEX project_field_run_scope ON project_field_run (opportunity_id, scope, created_at DESC);

CREATE TABLE project_field (
  run_id          bigint NOT NULL REFERENCES project_field_run(id) ON DELETE CASCADE,
  key             text NOT NULL,
  found           boolean NOT NULL,
  value           text,
  reason          text,
  document_id     bigint REFERENCES document(id) ON DELETE SET NULL,
  chunk_id        bigint REFERENCES document_chunk(id) ON DELETE SET NULL,
  locator         text,
  quote           text,
  PRIMARY KEY (run_id, key)
);
