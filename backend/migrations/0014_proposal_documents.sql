-- Documentos da proposta (add-proposal-documents): só os arquivos anexados pelo orçamentista entram na fila de análise.
CREATE TABLE proposal_document (
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  file_id         bigint NOT NULL REFERENCES file(id) ON DELETE CASCADE,
  -- 'user': anexado na página do projeto; 'migration': já tinha análise quando a capacidade entrou.
  origin          text NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'migration')),
  attached_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, file_id)
);
CREATE INDEX proposal_document_file ON proposal_document (file_id);
-- Última tarefa de análise de cada arquivo (situação do anexo), de qualquer situação.
CREATE INDEX task_key_latest ON task (key, id DESC) WHERE key IS NOT NULL;

-- Planilha-modelo escolhida quando a oportunidade (ou o lote) ainda não tem planilha de custo vigente.
-- O arquivo fica em TEMPLATES_DIR/planilhas/; guarda-se só o nome.
CREATE TABLE cost_study_template (
  opportunity_id  bigint NOT NULL REFERENCES opportunity(id) ON DELETE CASCADE,
  scope           text NOT NULL DEFAULT '',
  file_name       text NOT NULL,
  selected_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, scope)
);

-- Análises existentes preservadas: arquivos com análise registrada viram documentos anexados, sem reanálise.
INSERT INTO proposal_document (opportunity_id, file_id, origin)
SELECT a.opportunity_id, a.id, 'migration'
FROM file a
WHERE a.state <> 'removed' AND a.analyzed_at IS NOT NULL
ON CONFLICT DO NOTHING;

-- Fila pendente de arquivos não anexados é cancelada (decisão do orçamentista de 03/12/2026): só o anexado é analisado.
-- Para analisar um desses arquivos, basta anexá-lo. As tarefas em execução terminam normalmente; a de trava vencida
-- (trabalhador interrompido) seria retomada como pendente e também é cancelada.
UPDATE task t SET status = 'cancelled', finished_at = now(), locked_until = NULL,
  error = 'cancelada: arquivo não anexado à proposta (add-proposal-documents)'
WHERE t.type = 'analyze_file'
  AND (t.status = 'pending' OR (t.status = 'running' AND t.locked_until < now()))
  AND NOT EXISTS (SELECT 1 FROM proposal_document p WHERE p.file_id = (t.payload->>'fileId')::bigint);
