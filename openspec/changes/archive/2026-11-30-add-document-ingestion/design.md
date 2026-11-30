# Design

## Context

O inventário já registra cada arquivo das oportunidades e põe na fila uma tarefa `analyze_file` para os novos e alterados (sem executor até agora). As oportunidades-piloto têm centenas de arquivos por remessa (484 numa remessa da 2026-050), em PDF, DOCX, XLSX/XLSM, ZIP e KMZ, em português e espanhol. A extração da planilha de custo (`cost-extraction`) já trata as planilhas "Calculo LT". O código segue a convenção do projeto: inglês, camadas por módulo (domain, application, infrastructure, presentation). As chaves da Anthropic e do Gemini vão no `.env` (decisão de 28/11/2026).

## Goals / Non-Goals

**Goals:**
- Ler, classificar, versionar e indexar os documentos, com a origem (arquivo, página, seção) de cada trecho.
- Uma camada única de modelos, com provedor e modelo por tarefa, saída validada e registro local de cada chamada.
- Consulta com filtros e citação obrigatória, que declara a ausência de fonte.

**Non-Goals:**
- Análise do RFP (matriz de exigências, riscos, comparação entre remessas): mudança `add-rfp-analysis`.
- DWG e imagens soltas (fotos, plantas escaneadas sem PDF).
- Rastreamento externo das chamadas.

## Decisions

### Módulos

- `model-gateway`: o único módulo que importa LangChain e pacotes de provedor (`@langchain/core`, `@langchain/anthropic`, `@langchain/google-genai`). Expõe, pela porta `ModelGateway`, três operações: `structured(task, input, schema)` (saída estruturada validada), `answerWithSources(task, question, passages)` (resposta com citações) e `embed(texts, purpose)`. Os demais módulos dependem só da porta.
- `documents`: executor da tarefa `analyze_file`: extração de texto, classificação, remessa e revisão, duplicidade, divisão em trechos e indexação.
- `knowledge-search`: consulta com filtros, busca vetorial no pgvector (SQL próprio) e resposta pela camada de modelos.

A busca vetorial é feita com SQL no próprio módulo, e não pelo `PGVectorStore` do LangChain, para manter o LangChain restrito à camada de modelos.

### Provedores e tarefas

Configuração por tarefa em JSON (`MODEL_TASKS` no ambiente ou arquivo `MODEL_TASKS_FILE`), com padrão no código:

| Tarefa | Padrão | Observação |
|---|---|---|
| `classify_document` | Anthropic `claude-opus-5-5`, esforço `low` | Só quando a seção e o título não bastam |
| `answer_with_sources` | Anthropic `claude-opus-5-5`, esforço `medium` | Resposta da consulta |
| `translate_answer` | Anthropic `claude-opus-5-5`, esforço `low` | Tradução da resposta para o espanhol |
| `embed_documents` | Gemini `gemini-embedding-001`, 1.536 dimensões | Trechos e perguntas |

- Provedores cadastrados: `anthropic` (`ANTHROPIC_API_KEY`) e `gemini` (`GEMINI_API_KEY`, ou `GOOGLE_API_KEY`). Um terceiro provedor entra como um novo adaptador da porta `ChatProvider`, sem mudar os módulos que usam a camada.
- A configuração é validada ao subir: tarefa com provedor desconhecido ou sem credencial é recusada com o motivo, e a rota `GET /model-gateway/tasks` mostra a configuração e a situação de cada tarefa.
- No `claude-opus-5-5` o raciocínio não pode ser desligado; o custo é controlado pelo esforço (`outputConfig.effort`), sempre explícito. O uso forçado de ferramenta é recusado por esse modelo, então a saída estruturada usa o formato JSON (`withStructuredOutput(..., { method: "jsonSchema" })` → `output_config.format`), não a chamada de ferramenta.
- Recusa do modelo (`stop_reason: "refusal"`) é tratada como falha da chamada e registrada com a categoria.

### Saída estruturada validada

Todo esquema é Zod. A resposta é validada; se falhar, a chamada é repetida uma vez com a mensagem do erro; se falhar de novo, a tarefa registra a falha e não grava o resultado.

### Citações (tarefa 3.7)

As citações nativas existem na Anthropic (blocos `document` com `citations: {enabled: true}`) mas não no Gemini, e não combinam com a saída estruturada. A resposta usa um formato comum aos provedores: os trechos vão numerados no pedido, e o modelo devolve, por esquema, `{ found, answer, citations: [{ passage, quote }] }`. A camada confere cada citação: o número precisa existir entre os trechos enviados e a citação (`quote`) precisa aparecer no texto do trecho (comparação sem acento, caixa e espaço extra). Resposta sem citação válida vira "informação não encontrada". As citações nativas da Anthropic ficam como opção futura do adaptador, sem mudar a porta.

### Embeddings

`gemini-embedding-001` com 1.536 dimensões (`outputDimensionality`), `taskType` de documento para os trechos e de consulta para as perguntas; vetores normalizados. Cada trecho grava o modelo e a dimensão; a tabela `embedding_index` guarda o modelo vigente do índice. Se o modelo configurado diferir do índice, a consulta é recusada até a reindexação (`POST /embedding-index/reindex`, tarefa `reindex_embeddings`; se a dimensão mudar, a coluna é recriada). A coluna é `vector(1536)` com índice HNSW de cosseno.

### Registro das chamadas

Tabela `model_call`: tarefa, provedor, modelo, início, duração, tokens de entrada, saída e cache (de `usage_metadata`), situação (`succeeded`, `invalid_output`, `refused`, `failed`), tentativa, erro e o contexto (oportunidade, documento, consulta). Perguntas e trechos não vão para fora; o texto enviado também não é gravado na tabela, só o tamanho.

### Extração

| Formato | Como | Origem do trecho |
|---|---|---|
| PDF | `pdfjs-dist` por página; página sem texto passa por OCR | página |
| PDF digitalizado | `pdftoppm` (Poppler) + `tesseract` com `por+spa` no contêiner do trabalhador (decisão de 28/11/2026) | página (OCR) |
| DOCX | `mammoth` em HTML; títulos viram seções | seção (título) |
| XLSX, XLSM | leitor do pacote `spreadsheets`, aba por aba, linhas com valores | aba e intervalo de linhas |
| ZIP | `yauzl`, até 3 níveis, 500 arquivos e 200 MB descompactados; cada arquivo interno vira um documento filho da mesma remessa | caminho dentro do ZIP + origem do arquivo interno |
| KMZ | `doc.kml` do pacote: linhas do traçado (coordenadas), extensão pela fórmula de Haversine, nomes e descrições dos marcadores | — |

O OCR só roda se `pdftoppm` e `tesseract` existirem; sem eles, o PDF sem texto fica com a situação `no_text` e o motivo.

### O que é analisado (tarefa 1.4)

Decisão de 28/11/2026: tudo entra, com limites configuráveis.
- Analisados: PDF, DOCX, XLSX, XLSM, ZIP, KMZ, TXT, CSV.
- Fora: acima de `DOCUMENT_MAX_MB` (padrão 50 MB), imagens soltas, DWG (já fora pelo inventário), atalhos do Google Drive.
- Planilhas de custo ("Calculo LT" ou do tamanho típico, na seção de estudo de custo) não são indexadas como texto: são da extração da planilha de custo. O documento é registrado como `cost`, sem trechos.
- A análise registra o tamanho, as páginas, os trechos e os caracteres enviados para embeddings de cada documento (o Gemini não informa tokens nessa chamada), para medir o custo.

### Rotas

`GET /opportunities/:id/documents` (com `kind`, `currentOnly`, `includeDuplicates`), `GET /opportunities/:id/documents/summary`, `GET /documents/:id`, `POST /files/:id/analysis`, `GET /embedding-index`, `POST /embedding-index/reindex`, `GET /knowledge/filters`, `POST /knowledge/queries`, `GET /knowledge/queries[/:id]`, `POST /knowledge/queries/:id/translation`, `GET /model-gateway/tasks`, `GET /model-calls?<contexto>`.

### Classificação

Primeiro pela seção da pasta e pelo nome (regras do domínio), depois, se a regra não decide, pelo conteúdo na tarefa `classify_document`:

| Seção ou padrão | Tipo |
|---|---|
| Documentos do Cliente, Edital, RFP | `client` |
| Engenharia, Topografia e Sondagem | `engineering` |
| Cotações | `supplier` |
| ANEEL | `aneel` |
| Documentos da Proposta, Proposta Entregue | `proposal` |
| Estudo de Custo | `cost` |
| Contrato, Minuta | `contract` |
| Ficha de Projeto, Reuniões, Apresentação, Fundiário, Meio Ambiente | `internal` |

Subtipos pelo nome do arquivo e pelo título: termo de referência, especificação técnica, matriz de risco, minuta de contrato, proposta técnica, proposta comercial, cotação, cronograma, lista de materiais, entre outros.

### Remessa, revisão e vigência

Remessa: a pasta com data abaixo da seção (já lida pelo inventário: `delivery_date`). Revisão: das pastas e do nome (`R0`, `R2`, `Rev.1`). Documentos da mesma família (mesmo tipo, mesmo lote e mesmo nome sem a revisão, a data e a extensão) formam uma série; a revisão mais alta (ou a remessa mais recente, quando não há revisão) é a vigente; as demais ficam consultáveis como anteriores.

### Duplicidade

Arquivos com o mesmo hash nas seções Documentos da Proposta e Proposta Entregue são um documento só: o de Proposta Entregue é o oficial (`delivered = true`), o outro aponta para ele (`duplicate_of`) e não gera trechos. Arquivos idênticos em outras seções também não são indexados duas vezes; o primeiro vira a referência.

### Trechos

Até cerca de 1.200 caracteres por trecho, com sobreposição de 150, sem cortar no meio da página ou da seção; cada trecho guarda documento, página ou seção, posição e idioma detectado (português ou espanhol, por frequência de palavras).

### Consulta

Filtros: oportunidade, cliente, tipo de documento, tensão (das linhas extraídas da planilha de custo) e período (data da remessa ou da modificação). Por padrão, só revisões vigentes e sem duplicados. Os 12 trechos mais próximos vão para `answer_with_sources`. A resposta é em português, com o trecho citado no idioma original; a tradução para o espanhol é a tarefa `translate_answer`, sob demanda. Cada citação abre o painel de origem com arquivo, página ou seção, revisão e trecho.

### Comparação entre provedores

Um conjunto de perguntas em JSON (`backend/eval/questions.json`, montado com a equipe: pergunta, oportunidade, resposta esperada, documento esperado) roda por um comando de linha (`npm run compare-providers -w backend -- --providers anthropic:claude-opus-5-5,gemini:<modelo>`) nos provedores informados; os trechos são os mesmos para todos e o resultado traz, por provedor, acerto (só nas perguntas validadas), presença de citação válida, tokens e tempo, num arquivo novo da pasta de saída.

## Risks / Trade-offs

- Custo de embeddings e de modelo nas pastas volumosas → limites de tamanho e de tipo, classificação por regra antes do modelo, e registro de tokens por documento.
- OCR lento e impreciso em tabelas → só nas páginas sem texto; situação `ocr` marcada no trecho.
- Citação conferida por texto pode recusar paráfrases → o esquema pede trecho literal; a recusa vira "não encontrado", nunca uma resposta sem fonte.
- Gemini sem citações nativas → formato comum por esquema, conferido pela camada.
- Troca do modelo de embeddings exige reindexar tudo → bloqueio explícito da consulta até terminar.
