-- Extração da planilha de custo (add-cost-workbook-extraction).
-- Cada extração é uma versão: arquivo, data de modificação, tamanho e versão do mapa. Extrair de novo a
-- mesma versão não duplica; uma versão nova do arquivo gera outra extração e as anteriores ficam no histórico.
-- Todo valor guarda a origem no formato do Excel ("RT!S42"); erro de fórmula fica nulo, com o tipo do erro.
-- A carga inicial do base.json entra como extração de origem 'base_json', substituída quando a planilha
-- vigente da mesma oportunidade e escopo é extraída.

CREATE TABLE extraction (
  id                bigserial PRIMARY KEY,
  source            text NOT NULL CHECK (source IN ('workbook', 'base_json')),
  -- Identidade pela pasta; a ligação com a oportunidade existe quando ela já foi inventariada.
  opportunity_id    bigint REFERENCES opportunity(id) ON DELETE CASCADE,
  folder            text NOT NULL,
  scope             text NOT NULL DEFAULT '',
  file_id           bigint REFERENCES file(id) ON DELETE SET NULL,
  file_name         text NOT NULL,
  file_path         text,
  file_size         bigint,
  file_modified_at  timestamptz,
  file_hash         text,
  map_version       text,
  task_id           bigint REFERENCES task(id) ON DELETE SET NULL,
  status            text NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'superseded')),
  -- Chave do registro no base.json e marca de planilha com erro de cálculo dada pela base.
  base_key          text UNIQUE,
  base_calc_error   boolean,
  superseded_by     bigint REFERENCES extraction(id) ON DELETE SET NULL,
  superseded_at     timestamptz,
  calc_mode         text,
  sheet_count       integer,
  sheets            jsonb,
  -- Resumo de conferência mostrado na tela Planilha vigente.
  summary           jsonb,
  started_at        timestamptz NOT NULL DEFAULT now(),
  finished_at       timestamptz,
  duration_ms       integer,
  error             text
);

-- Uma extração concluída por versão do arquivo e do mapa.
CREATE UNIQUE INDEX extraction_version ON extraction (file_id, file_modified_at, file_size, map_version)
  WHERE source = 'workbook' AND status = 'completed';
CREATE INDEX extraction_opportunity ON extraction (opportunity_id, scope, started_at DESC);
CREATE INDEX extraction_folder ON extraction (folder, scope) WHERE source = 'base_json';

-- Registros da carga inicial, como vieram do base.json (blocos ofertas, linhas, histogramas, producao e solos).
CREATE TABLE initial_load_record (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  block          text NOT NULL CHECK (block IN ('ofertas', 'linhas', 'histogramas', 'producao', 'solos')),
  position       integer NOT NULL,
  line           integer,
  data           jsonb NOT NULL,
  source         text NOT NULL DEFAULT 'base.json'
);
CREATE INDEX initial_load_record_extraction ON initial_load_record (extraction_id, block);

-- Linhas de transmissão ou trechos (aba Datos) e as abas da série de cada uma.
CREATE TABLE extraction_line (
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  number         integer NOT NULL,
  voltage_kv     double precision,
  name           text NOT NULL,
  length_km      double precision,
  states         jsonb NOT NULL DEFAULT '[]',
  sheets         jsonb NOT NULL DEFAULT '{}',
  source         jsonb NOT NULL,
  PRIMARY KEY (extraction_id, number)
);

-- Custo e venda por grupo (RT = total, linha nula; R{n} = linha n).
CREATE TABLE extraction_cost_group (
  id                      bigserial PRIMARY KEY,
  extraction_id           bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  line                    integer,
  sheet                   text NOT NULL,
  sort_order              integer NOT NULL,
  section                 text,
  kind                    text NOT NULL CHECK (kind IN ('item', 'group', 'subtotal', 'total', 'section')),
  name                    text NOT NULL,
  net_cost                double precision,
  tax_inclusive_cost      double precision,
  direct_billing          double precision,
  elecnor_cost            double precision,
  spare_parts_cost        double precision,
  sale                    double precision,
  sale_without_insurance  double precision,
  source                  jsonb NOT NULL,
  errors                  jsonb
);
CREATE INDEX extraction_cost_group_extraction ON extraction_cost_group (extraction_id, line);

-- Serviços por atividade (S{n}), com o bloco normalizado de custo e venda.
CREATE TABLE extraction_activity (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  line           integer NOT NULL,
  sheet          text NOT NULL,
  sort_order     integer NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('item', 'group', 'subtotal', 'total', 'section')),
  code           text,
  group_name     text,
  subgroup       text,
  name           text NOT NULL,
  unit           text,
  quantity       double precision,
  unit_cost      double precision,
  total_cost     double precision,
  per_km         double precision,
  per_tower      double precision,
  sale           double precision,
  fields         jsonb NOT NULL,
  source         jsonb NOT NULL,
  errors         jsonb
);
CREATE INDEX extraction_activity_extraction ON extraction_activity (extraction_id, line);

-- Cronograma e produção por atividade (CR{n}).
CREATE TABLE extraction_schedule (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  line           integer NOT NULL,
  sheet          text NOT NULL,
  sort_order     integer NOT NULL,
  section        text NOT NULL,
  group_name     text NOT NULL,
  subgroup       text NOT NULL,
  name           text NOT NULL,
  unit           text NOT NULL,
  quantity       double precision NOT NULL,
  crews          integer NOT NULL,
  start_month    double precision,
  end_month      double precision,
  source         jsonb NOT NULL
);
CREATE INDEX extraction_schedule_extraction ON extraction_schedule (extraction_id, line);

-- Histograma mensal em quantidade (HT = total, linha nula; H{n}).
CREATE TABLE extraction_histogram (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  line           integer,
  sheet          text NOT NULL,
  block          text NOT NULL,
  sort_order     integer NOT NULL,
  code           text,
  name           text NOT NULL,
  unit           text NOT NULL,
  -- [{number, date, value, error?}]; o mês i está na coluna inicial do intervalo de origem + i.
  months         jsonb NOT NULL,
  source         text NOT NULL,
  name_source    text NOT NULL
);
CREATE INDEX extraction_histogram_extraction ON extraction_histogram (extraction_id, line, block);

-- Desembolso mensal de custo e venda (DT = total, linha nula; D{n}).
CREATE TABLE extraction_disbursement (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  line           integer,
  sheet          text NOT NULL,
  table_key      text NOT NULL,
  sort_order     integer NOT NULL,
  section        text,
  kind           text NOT NULL,
  name           text NOT NULL,
  fields         jsonb NOT NULL,
  months         jsonb,
  source         jsonb NOT NULL,
  months_source  text,
  errors         jsonb
);
CREATE INDEX extraction_disbursement_extraction ON extraction_disbursement (extraction_id, line);

-- Valores únicos: identificação (Info&Cond), dados de linha e de resumo (RT, R{n}, CR{n}), financeiros (BDI, K) e riscos.
CREATE TABLE extraction_indicator (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  category       text NOT NULL,
  sheet          text NOT NULL,
  line           integer,
  group_name     text NOT NULL,
  key            text NOT NULL,
  number_value   double precision,
  text_value     text,
  unit           text,
  source         text,
  error          text
);
CREATE INDEX extraction_indicator_extraction ON extraction_indicator (extraction_id, sheet, key);

-- Financeiros: venda, custo, margem, impostos, BAI e BDI (aba BDI) e coeficientes, contingência e margem-alvo (aba K).
CREATE VIEW extraction_financial AS
  SELECT * FROM extraction_indicator WHERE category = 'financial';

-- Composição das equipes (DesEquipos).
CREATE TABLE extraction_crew (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  number         integer NOT NULL,
  description    text NOT NULL,
  people         double precision NOT NULL,
  roles          integer NOT NULL,
  source         jsonb NOT NULL,
  UNIQUE (extraction_id, number)
);

CREATE TABLE extraction_crew_item (
  id          bigserial PRIMARY KEY,
  crew_id     bigint NOT NULL REFERENCES extraction_crew(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('labor', 'equipment', 'fixed_cost')),
  sort_order  integer NOT NULL,
  code        double precision,
  name        text NOT NULL,
  quantity    double precision,
  fields      jsonb NOT NULL,
  source      jsonb NOT NULL,
  errors      jsonb
);
CREATE INDEX extraction_crew_item_crew ON extraction_crew_item (crew_id);

-- Dados técnicos por linha das abas de engenharia.
CREATE TABLE extraction_technical_datum (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  sheet          text NOT NULL,
  line           integer,
  group_name     text NOT NULL,
  key            text NOT NULL,
  number_value   double precision,
  text_value     text,
  unit           text,
  source         text,
  error          text
);
CREATE INDEX extraction_technical_datum_extraction ON extraction_technical_datum (extraction_id, sheet, line);

-- Erros de fórmula, abas ausentes, posições e identificações divergentes.
CREATE TABLE extraction_finding (
  id             bigserial PRIMARY KEY,
  extraction_id  bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  kind           text NOT NULL,
  sheet          text,
  cell           text,
  detail         text NOT NULL,
  expected       text,
  found          text
);
CREATE INDEX extraction_finding_extraction ON extraction_finding (extraction_id, kind);
