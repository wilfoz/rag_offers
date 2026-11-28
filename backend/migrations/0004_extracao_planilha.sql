-- Extração da planilha de custo (add-cost-workbook-extraction, tarefas 3.1, 4.1, 4.2 e 4.3).
-- Cada extração é uma versão: arquivo, data de modificação, tamanho e versão do mapa. Extrair de novo a
-- mesma versão não duplica; uma versão nova do arquivo gera outra extração e as anteriores ficam no histórico.
-- Todo valor guarda a origem no formato do Excel ("RT!S42"); erro de fórmula fica nulo, com o tipo do erro.
-- A carga inicial do base.json entra como extração de origem 'base.json', substituída quando a planilha
-- vigente da mesma oportunidade e escopo é extraída.

CREATE TABLE extracao (
  id                     bigserial PRIMARY KEY,
  origem                 text NOT NULL CHECK (origem IN ('planilha', 'base.json')),
  -- Identidade pela pasta; a ligação com a oportunidade existe quando ela já foi inventariada.
  oportunidade_id        bigint REFERENCES oportunidade(id) ON DELETE CASCADE,
  pasta                  text NOT NULL,
  escopo                 text NOT NULL DEFAULT '',
  arquivo_id             bigint REFERENCES arquivo(id) ON DELETE SET NULL,
  arquivo_nome           text NOT NULL,
  arquivo_caminho        text,
  arquivo_tamanho        bigint,
  arquivo_modificado_em  timestamptz,
  arquivo_hash           text,
  mapa_versao            text,
  tarefa_id              bigint REFERENCES tarefa(id) ON DELETE SET NULL,
  situacao               text NOT NULL CHECK (situacao IN ('em_andamento', 'concluida', 'falhou', 'substituida')),
  -- Chave do registro no base.json e marca de planilha com erro de cálculo dada pela base.
  base_chave             text UNIQUE,
  base_erro_calculo      boolean,
  substituida_por        bigint REFERENCES extracao(id) ON DELETE SET NULL,
  substituida_em         timestamptz,
  modo_calculo           text,
  abas_no_arquivo        integer,
  abas                   jsonb,
  -- Resumo de conferência mostrado na tela Planilha vigente.
  resumo                 jsonb,
  iniciada_em            timestamptz NOT NULL DEFAULT now(),
  concluida_em           timestamptz,
  duracao_ms             integer,
  erro                   text
);

-- Uma extração concluída por versão do arquivo e do mapa.
CREATE UNIQUE INDEX extracao_versao ON extracao (arquivo_id, arquivo_modificado_em, arquivo_tamanho, mapa_versao)
  WHERE origem = 'planilha' AND situacao = 'concluida';
CREATE INDEX extracao_oportunidade ON extracao (oportunidade_id, escopo, iniciada_em DESC);
CREATE INDEX extracao_pasta ON extracao (pasta, escopo) WHERE origem = 'base.json';

-- Registros da carga inicial, como vieram do base.json (blocos ofertas, linhas, histogramas, producao e solos).
CREATE TABLE carga_inicial_registro (
  id            bigserial PRIMARY KEY,
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  bloco         text NOT NULL CHECK (bloco IN ('ofertas', 'linhas', 'histogramas', 'producao', 'solos')),
  indice        integer NOT NULL,
  linha         integer,
  dados         jsonb NOT NULL,
  origem        text NOT NULL DEFAULT 'base.json'
);
CREATE INDEX carga_inicial_extracao ON carga_inicial_registro (extracao_id, bloco);

-- Linhas de transmissão ou trechos (aba Datos) e as abas da série de cada uma.
CREATE TABLE extracao_linha (
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  numero        integer NOT NULL,
  tensao_kv     double precision,
  nome          text NOT NULL,
  extensao_km   double precision,
  ufs           jsonb NOT NULL DEFAULT '[]',
  abas          jsonb NOT NULL DEFAULT '{}',
  origem        jsonb NOT NULL,
  PRIMARY KEY (extracao_id, numero)
);

-- Custo e venda por grupo (RT = total, linha nula; R{n} = linha n).
CREATE TABLE extracao_grupo_custo (
  id                    bigserial PRIMARY KEY,
  extracao_id           bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  linha                 integer,
  aba                   text NOT NULL,
  ordem                 integer NOT NULL,
  secao                 text,
  tipo                  text NOT NULL CHECK (tipo IN ('item', 'grupo', 'subtotal', 'total', 'secao')),
  nome                  text NOT NULL,
  custo_neto            double precision,
  custo_impostos        double precision,
  faturamento_direto    double precision,
  custo_elecnor         double precision,
  custo_sobressalentes  double precision,
  venda                 double precision,
  venda_sem_seguros     double precision,
  origem                jsonb NOT NULL,
  erros                 jsonb
);
CREATE INDEX extracao_grupo_custo_ext ON extracao_grupo_custo (extracao_id, linha);

-- Serviços por atividade (S{n}), com o bloco normalizado de custo e venda.
CREATE TABLE extracao_atividade (
  id              bigserial PRIMARY KEY,
  extracao_id     bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  linha           integer NOT NULL,
  aba             text NOT NULL,
  ordem           integer NOT NULL,
  tipo            text NOT NULL CHECK (tipo IN ('item', 'grupo', 'subtotal', 'total', 'secao')),
  codigo          text,
  grupo           text,
  subgrupo        text,
  nome            text NOT NULL,
  unidade         text,
  quantidade      double precision,
  custo_unitario  double precision,
  custo_total     double precision,
  por_km          double precision,
  por_torre       double precision,
  venda           double precision,
  valores         jsonb NOT NULL,
  origem          jsonb NOT NULL,
  erros           jsonb
);
CREATE INDEX extracao_atividade_ext ON extracao_atividade (extracao_id, linha);

-- Cronograma e produção por atividade (CR{n}).
CREATE TABLE extracao_cronograma (
  id            bigserial PRIMARY KEY,
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  linha         integer NOT NULL,
  aba           text NOT NULL,
  ordem         integer NOT NULL,
  secao         text NOT NULL,
  grupo         text NOT NULL,
  subgrupo      text NOT NULL,
  nome          text NOT NULL,
  unidade       text NOT NULL,
  quantidade    double precision NOT NULL,
  equipes       integer NOT NULL,
  mes_inicio    double precision,
  mes_fim       double precision,
  origem        jsonb NOT NULL
);
CREATE INDEX extracao_cronograma_ext ON extracao_cronograma (extracao_id, linha);

-- Histograma mensal em quantidade (HT = total, linha nula; H{n}).
CREATE TABLE extracao_histograma (
  id            bigserial PRIMARY KEY,
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  linha         integer,
  aba           text NOT NULL,
  bloco         text NOT NULL,
  ordem         integer NOT NULL,
  codigo        text,
  nome          text NOT NULL,
  unidade       text NOT NULL,
  -- [{numero, data, valor, erro?}]; o mês i está na coluna inicial do intervalo de origem + i.
  meses         jsonb NOT NULL,
  origem        text NOT NULL,
  origem_nome   text NOT NULL
);
CREATE INDEX extracao_histograma_ext ON extracao_histograma (extracao_id, linha, bloco);

-- Desembolso mensal de custo e venda (DT = total, linha nula; D{n}).
CREATE TABLE extracao_desembolso (
  id            bigserial PRIMARY KEY,
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  linha         integer,
  aba           text NOT NULL,
  tabela        text NOT NULL,
  ordem         integer NOT NULL,
  secao         text,
  tipo          text NOT NULL,
  nome          text NOT NULL,
  valores       jsonb NOT NULL,
  meses         jsonb,
  origem        jsonb NOT NULL,
  origem_meses  text,
  erros         jsonb
);
CREATE INDEX extracao_desembolso_ext ON extracao_desembolso (extracao_id, linha);

-- Valores únicos: identificação (Info&Cond), dados de linha e de resumo (RT, R{n}, CR{n}) e financeiros (BDI, K).
CREATE TABLE extracao_indicador (
  id             bigserial PRIMARY KEY,
  extracao_id    bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  categoria      text NOT NULL,
  aba            text NOT NULL,
  linha          integer,
  grupo          text NOT NULL,
  chave          text NOT NULL,
  valor_numero   double precision,
  valor_texto    text,
  unidade        text,
  origem         text,
  erro           text
);
CREATE INDEX extracao_indicador_ext ON extracao_indicador (extracao_id, aba, chave);

-- Financeiros: venda, custo, margem, impostos, BAI e BDI (aba BDI) e coeficientes, contingência e margem-alvo (aba K).
CREATE VIEW extracao_financeiro AS
  SELECT * FROM extracao_indicador WHERE categoria = 'financeiro';

-- Composição das equipes (DesEquipos).
CREATE TABLE extracao_equipe (
  id            bigserial PRIMARY KEY,
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  numero        integer NOT NULL,
  descricao     text NOT NULL,
  pessoas       double precision NOT NULL,
  cargos        integer NOT NULL,
  origem        jsonb NOT NULL,
  UNIQUE (extracao_id, numero)
);

CREATE TABLE extracao_equipe_item (
  id            bigserial PRIMARY KEY,
  equipe_id     bigint NOT NULL REFERENCES extracao_equipe(id) ON DELETE CASCADE,
  tipo          text NOT NULL CHECK (tipo IN ('mao_de_obra', 'equipamento', 'custo_fixo')),
  ordem         integer NOT NULL,
  codigo        double precision,
  nome          text NOT NULL,
  quantidade    double precision,
  valores       jsonb NOT NULL,
  origem        jsonb NOT NULL,
  erros         jsonb
);
CREATE INDEX extracao_equipe_item_equipe ON extracao_equipe_item (equipe_id);

-- Dados técnicos por linha das abas de engenharia.
CREATE TABLE extracao_dado_tecnico (
  id             bigserial PRIMARY KEY,
  extracao_id    bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  aba            text NOT NULL,
  linha          integer,
  grupo          text NOT NULL,
  chave          text NOT NULL,
  valor_numero   double precision,
  valor_texto    text,
  unidade        text,
  origem         text,
  erro           text
);
CREATE INDEX extracao_dado_tecnico_ext ON extracao_dado_tecnico (extracao_id, aba, linha);

-- Erros de fórmula, abas ausentes, posições e identificações divergentes.
CREATE TABLE extracao_ocorrencia (
  id            bigserial PRIMARY KEY,
  extracao_id   bigint NOT NULL REFERENCES extracao(id) ON DELETE CASCADE,
  tipo          text NOT NULL,
  aba           text,
  celula        text,
  detalhe       text NOT NULL,
  esperado      text,
  encontrado    text
);
CREATE INDEX extracao_ocorrencia_ext ON extracao_ocorrencia (extracao_id, tipo);
