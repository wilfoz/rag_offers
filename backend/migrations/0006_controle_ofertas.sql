-- Controle de Ofertas (add-offer-control-import): importações e registros da aba PROGRAMACIÓN.
-- A chave do registro é ano | código | data de entrega | ordem entre os iguais; reimportar atualiza sem duplicar.
-- A ligação com as oportunidades é calculada na leitura, a partir do inventário atual.

CREATE TABLE controle_importacao (
  id               bigserial PRIMARY KEY,
  arquivo_nome     text NOT NULL,
  arquivo_caminho  text NOT NULL,
  arquivo_tamanho  bigint NOT NULL,
  arquivo_modificado_em timestamptz NOT NULL,
  arquivo_hash     text NOT NULL,
  -- Data do nome do arquivo ("… - 2026.11.26.xlsx"), quando houver.
  data_no_nome     date,
  importada_em     timestamptz NOT NULL DEFAULT now(),
  registros        integer NOT NULL,
  novos            integer NOT NULL,
  atualizados      integer NOT NULL,
  inalterados      integer NOT NULL,
  ausentes         integer NOT NULL,
  colunas          jsonb NOT NULL,
  cabecalhos_repetidos jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE controle_registro (
  id                  bigserial PRIMARY KEY,
  chave               text NOT NULL UNIQUE,
  ano                 integer NOT NULL,
  codigo_texto        text,
  codigo_numero       integer,
  codigo_sufixo       text,
  area                text,
  cliente             text,
  projeto             text,
  data_entrega        date,
  data_entrega_texto  text,
  ano_apresentacao    integer,
  valor_estimado      double precision,
  valor_texto         text,
  observacao          text,
  situacao            text,
  filtro              integer,
  -- Linha e origem na última importação em que o registro apareceu.
  linha               integer NOT NULL,
  origem              text NOT NULL,
  importacao_id       bigint NOT NULL REFERENCES controle_importacao(id),
  -- Falso quando o registro não aparece no arquivo importado por último.
  presente            boolean NOT NULL DEFAULT true,
  criado_em           timestamptz NOT NULL DEFAULT now(),
  atualizado_em       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX controle_registro_codigo ON controle_registro (ano, codigo_numero);
