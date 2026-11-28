-- Controle de Ofertas (add-offer-control-import): importações e registros da aba PROGRAMACIÓN.
-- A chave do registro é ano | código | data de entrega | ordem entre os iguais; reimportar atualiza sem duplicar.
-- A ligação com as oportunidades é calculada na leitura, a partir do inventário atual.

CREATE TABLE offer_control_import (
  id                bigserial PRIMARY KEY,
  file_name         text NOT NULL,
  file_path         text NOT NULL,
  file_size         bigint NOT NULL,
  file_modified_at  timestamptz NOT NULL,
  file_hash         text NOT NULL,
  -- Data do nome do arquivo ("… - 2026.11.26.xlsx"), quando houver.
  name_date         date,
  imported_at       timestamptz NOT NULL DEFAULT now(),
  records           integer NOT NULL,
  added             integer NOT NULL,
  updated           integer NOT NULL,
  unchanged         integer NOT NULL,
  missing           integer NOT NULL,
  columns           jsonb NOT NULL,
  repeated_headers  jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE offer_control_record (
  id                  bigserial PRIMARY KEY,
  key                 text NOT NULL UNIQUE,
  year                integer NOT NULL,
  code_text           text,
  code_number         integer,
  code_suffix         text,
  area                text,
  client              text,
  project             text,
  delivery_date       date,
  delivery_date_text  text,
  presentation_year   integer,
  estimated_value     double precision,
  value_text          text,
  notes               text,
  status              text,
  current_flag        integer,
  -- Linha e origem na última importação em que o registro apareceu.
  row_number          integer NOT NULL,
  source              text NOT NULL,
  import_id           bigint NOT NULL REFERENCES offer_control_import(id),
  -- Falso quando o registro não aparece no arquivo importado por último.
  present             boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX offer_control_record_code ON offer_control_record (year, code_number);
