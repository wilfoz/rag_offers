-- Inventário: pastas raiz, oportunidades, arquivos e histórico.

CREATE TABLE root_folder (
  id             bigserial PRIMARY KEY,
  -- Caminho como o processo o enxerga (no contêiner, a pasta montada como somente leitura).
  path           text NOT NULL UNIQUE,
  name           text NOT NULL,
  -- Falso quando o sistema conseguiu permissão de escrita: a montagem deveria ser somente leitura.
  read_only      boolean NOT NULL,
  registered_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE opportunity (
  id              bigserial PRIMARY KEY,
  root_folder_id  bigint NOT NULL REFERENCES root_folder(id) ON DELETE CASCADE,
  -- Nome da subpasta de primeiro nível: é a identidade da oportunidade.
  folder          text NOT NULL,
  category        text NOT NULL CHECK (category IN ('proposal', 'auction_study', 'non_standard')),
  code            text,
  project_type    text,
  client          text,
  project         text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  removed_at      timestamptz,
  UNIQUE (root_folder_id, folder)
);

CREATE TABLE inventory (
  id              bigserial PRIMARY KEY,
  root_folder_id  bigint NOT NULL REFERENCES root_folder(id) ON DELETE CASCADE,
  task_id         bigint REFERENCES task(id) ON DELETE SET NULL,
  status          text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  opportunities   integer NOT NULL DEFAULT 0,
  files           integer NOT NULL DEFAULT 0,
  added           integer NOT NULL DEFAULT 0,
  changed         integer NOT NULL DEFAULT 0,
  unchanged       integer NOT NULL DEFAULT 0,
  removed         integer NOT NULL DEFAULT 0,
  out_of_scope    integer NOT NULL DEFAULT 0,
  cloud_only      integer NOT NULL DEFAULT 0,
  queued          integer NOT NULL DEFAULT 0,
  -- Pastas que não puderam ser lidas: os arquivos já conhecidos abaixo delas não são dados como removidos.
  errors          jsonb NOT NULL DEFAULT '[]'::jsonb,
  error           text
);

CREATE TABLE file (
  id                    bigserial PRIMARY KEY,
  opportunity_id        bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  -- Caminho relativo à pasta da oportunidade, com "/" como separador.
  path                  text NOT NULL,
  name                  text NOT NULL,
  extension             text NOT NULL,
  size                  bigint NOT NULL,
  modified_at           timestamptz NOT NULL,
  -- SHA-256, calculado só quando tamanho ou data mudam.
  hash                  text,
  section               text,
  delivery_date         date,
  revision              text,
  -- Resultado do último inventário.
  state                 text NOT NULL CHECK (state IN ('new', 'unchanged', 'changed', 'removed')),
  -- Situação em relação à análise de conteúdo.
  analysis_status       text NOT NULL CHECK (analysis_status IN ('pending', 'analyzed', 'out_of_scope', 'cloud_only')),
  -- Registro da última análise; mantido quando o arquivo muda.
  analyzed_at           timestamptz,
  analyzed_size         bigint,
  analyzed_modified_at  timestamptz,
  analyzed_hash         text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  removed_at            timestamptz,
  UNIQUE (opportunity_id, path)
);

CREATE INDEX file_opportunity_section ON file (opportunity_id, section);

CREATE TABLE file_event (
  id               bigserial PRIMARY KEY,
  inventory_id     bigint NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
  file_id          bigint NOT NULL REFERENCES file(id) ON DELETE CASCADE,
  state            text NOT NULL CHECK (state IN ('new', 'changed', 'removed')),
  size_before      bigint,
  modified_before  timestamptz,
  queued           boolean NOT NULL DEFAULT false,
  recorded_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX file_event_inventory ON file_event (inventory_id);
