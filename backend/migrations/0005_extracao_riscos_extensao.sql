-- Decisões do orçamentista de 28/11/2026 (add-cost-workbook-extraction):
-- a extensão oficial de cada linha passa a ser a de R{n}, com a de Datos guardada para conferência;
-- a análise de riscos (Risk{n}) é extraída.

ALTER TABLE extracao_linha
  ADD COLUMN extensao_datos_km double precision,
  ADD COLUMN fonte_extensao text;

-- Riscos da linha n (Risk{n}), por categoria.
CREATE TABLE extracao_risco (
  id                    bigserial PRIMARY KEY,
  extracao_id           bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  linha                 integer NOT NULL,
  aba                   text NOT NULL,
  ordem                 integer NOT NULL,
  categoria             text,
  nome                  text NOT NULL,
  situacao              text,
  riscos_perceptiveis   text,
  consideracao          text,
  impacto_custo_pct     double precision,
  classe                text,
  ponderacao            double precision,
  impacto_ponderado     double precision,
  extra_custo           double precision,
  extra_custo_pct       double precision,
  valores               jsonb NOT NULL,
  origem                jsonb NOT NULL,
  erros                 jsonb
);
CREATE INDEX extracao_risco_ext ON extracao_risco (extracao_id, linha);
