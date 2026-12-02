-- Cotações de fornecedores (add-supplier-quote-ranking).

-- Cotação recebida: um arquivo da seção de cotações, com categoria, fornecedor e lote pelo caminho, a família de
-- revisões e o que a extração encontrou.
CREATE TABLE quote (
  id                bigserial PRIMARY KEY,
  opportunity_id    bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  file_id           bigint NOT NULL UNIQUE REFERENCES file(id) ON DELETE CASCADE,
  category          text NOT NULL,
  supplier_folder   text,
  lot               integer,
  family            text NOT NULL,
  -- Vigente da família quando nulo; senão, o arquivo que a substitui.
  superseded_by     bigint REFERENCES file(id) ON DELETE SET NULL,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'queued', 'extracting', 'extracted', 'no_prices', 'no_text', 'failed')),
  task_id           bigint REFERENCES task(id) ON DELETE SET NULL,
  document_id       bigint REFERENCES document(id) ON DELETE SET NULL,
  supplier          text,
  number            text,
  quote_date        date,
  valid_until       date,
  validity_days     integer,
  currency          text,
  taxes             text CHECK (taxes IN ('included', 'not_included', 'not_informed')),
  tax_rate_pct      double precision,
  tax_text          text,
  freight           text CHECK (freight IN ('included', 'not_included', 'not_informed')),
  freight_value     double precision,
  freight_text      text,
  payment_text      text,
  total             double precision,
  items_sum         double precision,
  dropped_items     integer,
  error             text,
  extracted_at      timestamptz
);
CREATE INDEX quote_opportunity ON quote (opportunity_id, category);

-- Item com preço, com a página do PDF de onde foi extraído.
CREATE TABLE quote_item (
  id           bigserial PRIMARY KEY,
  quote_id     bigint NOT NULL REFERENCES quote(id) ON DELETE CASCADE,
  position     integer NOT NULL,
  description  text NOT NULL,
  unit         text,
  quantity     double precision,
  unit_price   double precision,
  total_price  double precision,
  page         integer,
  locator      text
);
CREATE INDEX quote_item_quote ON quote_item (quote_id, position);

-- Normalização por oportunidade, escopo e categoria (fila normalize_quote_items).
CREATE TABLE quote_normalization (
  id              bigserial PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  category        text NOT NULL,
  status          text NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  task_id         bigint REFERENCES task(id) ON DELETE SET NULL,
  dropped         integer,
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz
);
CREATE INDEX quote_normalization_key ON quote_normalization (opportunity_id, scope, category, id DESC);

-- Item de comparação da categoria e associação de cada item cotado (com o fator de unidade).
CREATE TABLE quote_compare_item (
  id                bigserial PRIMARY KEY,
  normalization_id  bigint NOT NULL REFERENCES quote_normalization(id) ON DELETE CASCADE,
  position          integer NOT NULL,
  name              text NOT NULL,
  unit              text
);

CREATE TABLE quote_item_match (
  id               bigserial PRIMARY KEY,
  compare_item_id  bigint NOT NULL REFERENCES quote_compare_item(id) ON DELETE CASCADE,
  quote_item_id    bigint NOT NULL REFERENCES quote_item(id) ON DELETE CASCADE,
  factor           double precision NOT NULL,
  confidence       text NOT NULL CHECK (confidence IN ('high', 'low')),
  reason           text,
  status           text NOT NULL CHECK (status IN ('proposed', 'confirmed', 'rejected')),
  decided_at       timestamptz
);
CREATE INDEX quote_item_match_compare ON quote_item_match (compare_item_id);
