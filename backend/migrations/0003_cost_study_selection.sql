-- Arquivo vigente de estudo de custo, indicado pelo orçamentista.
-- Escopo: '' nas oportunidades comuns; nos estudos de leilão, a subpasta do lote
-- dentro da seção de estudo de custo (por exemplo 'Lote 04').
CREATE TABLE cost_study_selection (
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  file_id         bigint NOT NULL REFERENCES file(id) ON DELETE RESTRICT,
  -- O vigente é a versão oficial; a variante é a outra versão (com ou sem REIDI) do mesmo escopo.
  role            text NOT NULL CHECK (role IN ('current', 'variant')),
  reidi           text CHECK (reidi IN ('with_reidi', 'without_reidi')),
  selected_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, scope, file_id),
  CHECK (role = 'current' OR reidi IS NOT NULL)
);

CREATE UNIQUE INDEX cost_study_one_current ON cost_study_selection (opportunity_id, scope) WHERE role = 'current';
CREATE UNIQUE INDEX cost_study_one_per_reidi ON cost_study_selection (opportunity_id, scope, reidi) WHERE reidi IS NOT NULL;
