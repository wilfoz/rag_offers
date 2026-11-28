-- Decisões do orçamentista de 28/11/2026 (add-cost-workbook-extraction):
-- a extensão oficial de cada linha passa a ser a de R{n}, com a de Datos guardada para conferência;
-- a análise de riscos (Risk{n}) é extraída.

ALTER TABLE extraction_line
  ADD COLUMN datos_length_km double precision,
  ADD COLUMN length_source text;

-- Riscos da linha n (Risk{n}), por categoria.
CREATE TABLE extraction_risk (
  id                bigserial PRIMARY KEY,
  extraction_id     bigint NOT NULL REFERENCES extraction(id) ON DELETE CASCADE,
  line              integer NOT NULL,
  sheet             text NOT NULL,
  sort_order        integer NOT NULL,
  category          text,
  name              text NOT NULL,
  situation         text,
  perceived_risks   text,
  consideration     text,
  cost_impact_pct   double precision,
  rating            text,
  weighting         double precision,
  weighted_impact   double precision,
  extra_cost        double precision,
  extra_cost_pct    double precision,
  fields            jsonb NOT NULL,
  source            jsonb NOT NULL,
  errors            jsonb
);
CREATE INDEX extraction_risk_extraction ON extraction_risk (extraction_id, line);
