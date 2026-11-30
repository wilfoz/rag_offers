-- Ingestão de documentos, busca e camada de modelos (add-document-ingestion).

-- Cada chamada a modelo de linguagem ou de embeddings, sem o texto enviado (só o tamanho).
CREATE TABLE model_call (
  id              bigserial PRIMARY KEY,
  task            text NOT NULL,
  provider        text NOT NULL,
  model           text NOT NULL,
  attempt         integer NOT NULL DEFAULT 1,
  status          text NOT NULL CHECK (status IN ('succeeded', 'invalid_output', 'refused', 'failed')),
  started_at      timestamptz NOT NULL,
  duration_ms     integer NOT NULL,
  input_tokens    integer,
  output_tokens   integer,
  cache_read_tokens  integer,
  cache_write_tokens integer,
  input_chars     integer,
  error           text,
  -- Oportunidade, documento, consulta ou execução de comparação a que a chamada pertence.
  context         jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX model_call_started ON model_call (started_at DESC);
CREATE INDEX model_call_context ON model_call USING gin (context);

-- Documento: um arquivo do inventário (ou um arquivo dentro de um ZIP).
CREATE TABLE document (
  id                  bigserial PRIMARY KEY,
  file_id             bigint NOT NULL REFERENCES file(id) ON DELETE CASCADE,
  opportunity_id      bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  parent_id           bigint REFERENCES document(id) ON DELETE CASCADE,
  -- Caminho dentro do ZIP ('' para o próprio arquivo).
  member_path         text NOT NULL DEFAULT '',
  name                text NOT NULL,
  extension           text NOT NULL,
  hash                text,
  kind                text NOT NULL CHECK (kind IN ('client', 'engineering', 'supplier', 'aneel', 'proposal', 'cost', 'contract', 'internal')),
  subtype             text,
  -- Regra ou modelo que decidiu a classificação.
  classified_by       text NOT NULL CHECK (classified_by IN ('rule', 'model', 'default')),
  section             text,
  -- Lote, nos estudos de leilão.
  lot                 text,
  delivery_date       date,
  revision            text,
  -- Família de revisões: mesmo nome sem revisão e data, na mesma seção.
  family_key          text NOT NULL,
  is_current          boolean NOT NULL DEFAULT true,
  -- Duplicado de outro documento (mesmo hash): não gera trechos.
  duplicate_of        bigint REFERENCES document(id) ON DELETE SET NULL,
  -- Proposta Entregue: fonte oficial entre as cópias da proposta.
  delivered           boolean NOT NULL DEFAULT false,
  text_status         text NOT NULL CHECK (text_status IN ('text', 'ocr', 'no_text', 'skipped', 'failed')),
  status_detail       text,
  language            text,
  pages               integer,
  chunk_count         integer NOT NULL DEFAULT 0,
  -- Caracteres enviados para embeddings (o Gemini não informa os tokens dessa chamada).
  embedding_chars     integer NOT NULL DEFAULT 0,
  -- Traçado de KMZ: linhas, extensão e marcadores.
  route               jsonb,
  analyzed_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (file_id, member_path)
);
CREATE INDEX document_opportunity ON document (opportunity_id, kind);
CREATE INDEX document_family ON document (opportunity_id, family_key);
CREATE INDEX document_hash ON document (hash);

-- Trechos indexados para a busca.
CREATE TABLE document_chunk (
  id                bigserial PRIMARY KEY,
  document_id       bigint NOT NULL REFERENCES document(id) ON DELETE CASCADE,
  position          integer NOT NULL,
  page              integer,
  section           text,
  -- Origem legível: "página 12", "aba RT, linhas 8 a 42", "seção 3.2 Escopo".
  locator           text NOT NULL,
  ocr               boolean NOT NULL DEFAULT false,
  language          text,
  content           text NOT NULL,
  embedding         vector(1536),
  embedding_model   text,
  embedding_dim     integer
);
CREATE INDEX document_chunk_document ON document_chunk (document_id, position);
CREATE INDEX document_chunk_embedding ON document_chunk USING hnsw (embedding vector_cosine_ops);

-- Modelo de embeddings do índice; trocar de modelo exige reindexar tudo.
CREATE TABLE embedding_index (
  id            integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  model         text NOT NULL,
  dimension     integer NOT NULL,
  status        text NOT NULL CHECK (status IN ('ready', 'reindexing')),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Consultas feitas na tela de Consulta, com a resposta e as citações conferidas.
CREATE TABLE knowledge_query (
  id            bigserial PRIMARY KEY,
  question      text NOT NULL,
  filters       jsonb NOT NULL DEFAULT '{}'::jsonb,
  found         boolean NOT NULL,
  answer        text NOT NULL DEFAULT '',
  citations     jsonb NOT NULL DEFAULT '[]'::jsonb,
  rejected      integer NOT NULL DEFAULT 0,
  passages      integer NOT NULL DEFAULT 0,
  translation   text,
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
