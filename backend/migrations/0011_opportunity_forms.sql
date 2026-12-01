-- Fichas FI.ELN.GEN-06.06 (add-opportunity-forms).

-- Proposta de riscos para a tabela de riscos contratuais da 06.06B e da 06.06C (fila propose_form_risks).
CREATE TABLE form_risk_run (
  id               bigserial PRIMARY KEY,
  opportunity_id   bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope            text NOT NULL DEFAULT '',
  status           text NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  task_id          bigint REFERENCES task(id) ON DELETE SET NULL,
  rfp_analysis_id  bigint REFERENCES rfp_analysis(id) ON DELETE SET NULL,
  extraction_id    bigint REFERENCES extraction(id) ON DELETE SET NULL,
  candidates       integer,
  dropped          integer,
  error            text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz
);
CREATE INDEX form_risk_run_opportunity ON form_risk_run (opportunity_id, scope, id DESC);

-- Risco proposto para uma linha da tabela: resumo em espanhol e as fontes (riscos do RFP e linhas das abas Risk{n}).
CREATE TABLE form_risk (
  id          bigserial PRIMARY KEY,
  run_id      bigint NOT NULL REFERENCES form_risk_run(id) ON DELETE CASCADE,
  position    integer NOT NULL,
  topic       text NOT NULL,
  summary     text NOT NULL,
  -- [{id, origin, text, ref, source}]
  sources     jsonb NOT NULL,
  discarded   boolean NOT NULL DEFAULT false
);
CREATE INDEX form_risk_run_id ON form_risk (run_id, position);

-- Ficha gerada: arquivo novo na pasta de saída, com o registro de cada campo.
CREATE TABLE opportunity_form (
  id              bigserial PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  form            text NOT NULL CHECK (form IN ('A', 'B', 'C')),
  folder          text NOT NULL,
  file_name       text NOT NULL,
  -- Campos com dado (preenchidos com a fonte ou pendentes com o motivo), manuais e riscos escritos.
  fields          jsonb NOT NULL,
  manual          jsonb NOT NULL,
  risk_run_id     bigint REFERENCES form_risk_run(id) ON DELETE SET NULL,
  risks           integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX opportunity_form_opportunity ON opportunity_form (opportunity_id, scope, created_at DESC);
