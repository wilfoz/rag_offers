-- Arquivo vigente de estudo de custo, indicado pelo orçamentista (tarefa 2.2).
-- Escopo: '' nas oportunidades comuns; nos estudos de leilão, a subpasta do lote
-- dentro da seção de estudo de custo (por exemplo 'Lote 04').
CREATE TABLE estudo_custo_vigente (
  oportunidade_id  bigint NOT NULL REFERENCES oportunidade(id) ON DELETE CASCADE,
  escopo           text NOT NULL DEFAULT '',
  arquivo_id       bigint NOT NULL REFERENCES arquivo(id) ON DELETE RESTRICT,
  -- O vigente é a versão oficial; a variante é a outra versão (com ou sem REIDI) do mesmo escopo.
  papel            text NOT NULL CHECK (papel IN ('vigente', 'variante')),
  reidi            text CHECK (reidi IN ('com_reidi', 'sem_reidi')),
  indicado_em      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (oportunidade_id, escopo, arquivo_id),
  CHECK (papel = 'vigente' OR reidi IS NOT NULL)
);

CREATE UNIQUE INDEX estudo_custo_um_vigente ON estudo_custo_vigente (oportunidade_id, escopo) WHERE papel = 'vigente';
CREATE UNIQUE INDEX estudo_custo_um_por_reidi ON estudo_custo_vigente (oportunidade_id, escopo, reidi) WHERE reidi IS NOT NULL;
