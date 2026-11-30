-- Análise do RFP: exigências, riscos e efeitos sugeridos da comparação entre remessas (add-rfp-analysis).

CREATE TABLE rfp_analysis (
  id                  bigserial PRIMARY KEY,
  opportunity_id      bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  -- Lote nos estudos de leilão ('' nas demais oportunidades), como o escopo da planilha de custo.
  scope               text NOT NULL DEFAULT '',
  document_ids        bigint[] NOT NULL,
  -- Extração da planilha de custo vigente usada nas sugestões de atendimento.
  cost_extraction_id  bigint REFERENCES extraction(id) ON DELETE SET NULL,
  task_id             bigint REFERENCES task(id) ON DELETE SET NULL,
  status              text NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  requirements        integer NOT NULL DEFAULT 0,
  risks               integer NOT NULL DEFAULT 0,
  -- Itens propostos pelo modelo cujo trecho citado não estava no documento.
  discarded           integer NOT NULL DEFAULT 0,
  progress            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  started_at          timestamptz,
  finished_at         timestamptz,
  error               text
);
CREATE INDEX rfp_analysis_opportunity ON rfp_analysis (opportunity_id, scope, id DESC);

CREATE TABLE rfp_requirement (
  id                    bigserial PRIMARY KEY,
  analysis_id           bigint NOT NULL REFERENCES rfp_analysis(id) ON DELETE CASCADE,
  position              integer NOT NULL,
  category              text NOT NULL CHECK (category IN ('technical', 'commercial', 'contractual', 'hse')),
  text                  text NOT NULL,
  document_id           bigint REFERENCES document(id) ON DELETE SET NULL,
  -- Arquivo, caminho dentro do ZIP e nome: estáveis quando o arquivo é analisado de novo.
  file_id               bigint REFERENCES file(id) ON DELETE SET NULL,
  member_path           text NOT NULL DEFAULT '',
  document_name         text NOT NULL,
  chunk_id              bigint REFERENCES document_chunk(id) ON DELETE SET NULL,
  locator               text NOT NULL,
  quote                 text NOT NULL,
  -- Atendimento vigente, sugerido pelo modelo ou confirmado pelo orçamentista.
  compliance            text NOT NULL CHECK (compliance IN ('complies', 'deviation', 'to_clarify')),
  compliance_origin     text NOT NULL CHECK (compliance_origin IN ('suggested', 'confirmed')),
  suggested_compliance  text CHECK (suggested_compliance IN ('complies', 'deviation', 'to_clarify')),
  justification         text,
  -- Fatos da planilha usados: [{id, label, value, sheet, cell}].
  workbook_facts        jsonb NOT NULL DEFAULT '[]'::jsonb,
  confirmed_at          timestamptz,
  note                  text
);
CREATE INDEX rfp_requirement_analysis ON rfp_requirement (analysis_id, position);

CREATE TABLE rfp_risk (
  id            bigserial PRIMARY KEY,
  analysis_id   bigint NOT NULL REFERENCES rfp_analysis(id) ON DELETE CASCADE,
  position      integer NOT NULL,
  text          text NOT NULL,
  responsible   text NOT NULL CHECK (responsible IN ('contractor', 'client', 'shared', 'not_defined')),
  limit_text    text,
  document_id   bigint REFERENCES document(id) ON DELETE SET NULL,
  file_id       bigint REFERENCES file(id) ON DELETE SET NULL,
  member_path   text NOT NULL DEFAULT '',
  document_name text NOT NULL,
  chunk_id      bigint REFERENCES document_chunk(id) ON DELETE SET NULL,
  locator       text NOT NULL,
  quote         text NOT NULL
);
CREATE INDEX rfp_risk_analysis ON rfp_risk (analysis_id, position);

-- Efeito sugerido de um trecho alterado entre duas versões de um documento do cliente.
CREATE TABLE rfp_change_effect (
  before_document_id  bigint NOT NULL REFERENCES document(id) ON DELETE CASCADE,
  after_document_id   bigint NOT NULL REFERENCES document(id) ON DELETE CASCADE,
  passage_key         text NOT NULL,
  effect              text NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (before_document_id, after_document_id, passage_key)
);
