-- Montagem da proposta (add-proposal-assembly).

-- Revisões montadas: minuta até a aprovação do orçamentista; nunca "entregue" (isso fica no Controle de Ofertas).
CREATE TABLE proposal_draft (
  id              bigserial PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  revision        integer NOT NULL CHECK (revision >= 0),
  status          text NOT NULL CHECK (status IN ('draft', 'approved')),
  -- Subpasta da pasta de saída onde os arquivos foram gravados.
  folder          text NOT NULL,
  -- [{kind, name}]
  files           jsonb NOT NULL,
  -- Campos preenchidos e pendentes, com a fonte, e o que sobrou de marcador no documento.
  fields          jsonb NOT NULL,
  leftovers       jsonb NOT NULL DEFAULT '[]',
  -- Arquivos complementares indicados para esta revisão e a lista de alterações em relação à anterior.
  complementary   jsonb NOT NULL DEFAULT '[]',
  changes         jsonb,
  extraction_id   bigint REFERENCES extraction(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  approved_at     timestamptz,
  UNIQUE (opportunity_id, scope, revision)
);

-- Modelo do cliente escolhido para a planilha de preços ou o cronograma.
CREATE TABLE client_model (
  id              bigserial PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  kind            text NOT NULL CHECK (kind IN ('prices', 'schedule')),
  document_id     bigint NOT NULL REFERENCES document(id) ON DELETE CASCADE,
  status          text NOT NULL CHECK (status IN ('chosen', 'suggesting', 'suggested', 'failed')),
  task_id         bigint REFERENCES task(id) ON DELETE SET NULL,
  error           text,
  chosen_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (opportunity_id, scope, kind)
);

-- Sugestões do modelo: célula do modelo do cliente ← fato da planilha de custo; só as confirmadas são gravadas.
CREATE TABLE client_model_suggestion (
  id              bigserial PRIMARY KEY,
  model_id        bigint NOT NULL REFERENCES client_model(id) ON DELETE CASCADE,
  sheet           text NOT NULL,
  cell            text NOT NULL,
  row_text        text,
  -- {id, label, value, sheet, cell}
  fact            jsonb NOT NULL,
  reason          text,
  status          text NOT NULL CHECK (status IN ('suggested', 'confirmed', 'rejected')),
  decided_at      timestamptz
);
CREATE INDEX client_model_suggestion_model ON client_model_suggestion (model_id);
