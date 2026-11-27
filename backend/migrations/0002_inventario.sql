-- Inventário: pastas raiz, oportunidades, arquivos e histórico (tarefa 2.1).

CREATE TABLE pasta_raiz (
  id               bigserial PRIMARY KEY,
  -- Caminho como o processo o enxerga (no contêiner, a pasta montada como somente leitura).
  caminho          text NOT NULL UNIQUE,
  nome             text NOT NULL,
  -- Falso quando o sistema conseguiu permissão de escrita: a montagem deveria ser somente leitura.
  somente_leitura  boolean NOT NULL,
  registrada_em    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE oportunidade (
  id               bigserial PRIMARY KEY,
  pasta_raiz_id    bigint NOT NULL REFERENCES pasta_raiz(id) ON DELETE CASCADE,
  -- Nome da subpasta de primeiro nível: é a identidade da oportunidade.
  pasta            text NOT NULL,
  categoria        text NOT NULL CHECK (categoria IN ('proposta', 'estudo_leilao', 'fora_do_padrao')),
  codigo           text,
  tipo             text,
  cliente          text,
  empreendimento   text,
  criada_em        timestamptz NOT NULL DEFAULT now(),
  removida_em      timestamptz,
  UNIQUE (pasta_raiz_id, pasta)
);

CREATE TABLE inventario (
  id               bigserial PRIMARY KEY,
  pasta_raiz_id    bigint NOT NULL REFERENCES pasta_raiz(id) ON DELETE CASCADE,
  tarefa_id        bigint REFERENCES tarefa(id) ON DELETE SET NULL,
  situacao         text NOT NULL DEFAULT 'em_andamento' CHECK (situacao IN ('em_andamento', 'concluido', 'falhou')),
  iniciado_em      timestamptz NOT NULL DEFAULT now(),
  concluido_em     timestamptz,
  oportunidades    integer NOT NULL DEFAULT 0,
  arquivos         integer NOT NULL DEFAULT 0,
  novos            integer NOT NULL DEFAULT 0,
  alterados        integer NOT NULL DEFAULT 0,
  inalterados      integer NOT NULL DEFAULT 0,
  removidos        integer NOT NULL DEFAULT 0,
  fora_da_analise  integer NOT NULL DEFAULT 0,
  apenas_nuvem     integer NOT NULL DEFAULT 0,
  encaminhados     integer NOT NULL DEFAULT 0,
  -- Pastas que não puderam ser lidas: os arquivos já conhecidos abaixo delas não são dados como removidos.
  erros            jsonb NOT NULL DEFAULT '[]'::jsonb,
  erro             text
);

CREATE TABLE arquivo (
  id                       bigserial PRIMARY KEY,
  oportunidade_id          bigint NOT NULL REFERENCES oportunidade(id) ON DELETE CASCADE,
  -- Caminho relativo à pasta da oportunidade, com "/" como separador.
  caminho                  text NOT NULL,
  nome                     text NOT NULL,
  extensao                 text NOT NULL,
  tamanho                  bigint NOT NULL,
  modificado_em            timestamptz NOT NULL,
  -- SHA-256, calculado só quando tamanho ou data mudam.
  hash                     text,
  secao                    text,
  remessa_data             date,
  revisao                  text,
  -- Resultado do último inventário.
  estado                   text NOT NULL CHECK (estado IN ('novo', 'inalterado', 'alterado', 'removido')),
  -- Situação em relação à análise de conteúdo.
  situacao                 text NOT NULL CHECK (situacao IN ('a_analisar', 'analisado', 'fora_da_analise', 'apenas_nuvem')),
  -- Registro da última análise; mantido quando o arquivo muda.
  analisado_em             timestamptz,
  analisado_tamanho        bigint,
  analisado_modificado_em  timestamptz,
  analisado_hash           text,
  criado_em                timestamptz NOT NULL DEFAULT now(),
  atualizado_em            timestamptz NOT NULL DEFAULT now(),
  removido_em              timestamptz,
  UNIQUE (oportunidade_id, caminho)
);

CREATE INDEX arquivo_oportunidade_secao ON arquivo (oportunidade_id, secao);

CREATE TABLE arquivo_evento (
  id               bigserial PRIMARY KEY,
  inventario_id    bigint NOT NULL REFERENCES inventario(id) ON DELETE CASCADE,
  arquivo_id       bigint NOT NULL REFERENCES arquivo(id) ON DELETE CASCADE,
  estado           text NOT NULL CHECK (estado IN ('novo', 'alterado', 'removido')),
  tamanho_antes    bigint,
  modificado_antes timestamptz,
  encaminhado      boolean NOT NULL DEFAULT false,
  registrado_em    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX arquivo_evento_inventario ON arquivo_evento (inventario_id);
