# Design

## Context

Motivação e decisões do orçamentista em `proposal.md`. Estado atual que molda o desenho:

- **Inventário enfileira tudo:** `RunInventory.compareOpportunity` (`inventory/application/run-inventory.use-case.ts`) chama `files.applyInventoryChange`, que devolve `toAnalyze` (novos e alterados com `analysis_status = 'pending'`), e enfileira `analyze_file` para todos, na mesma transação.
- **"Iniciar análise":** `ProjectPageQueries.startAnalysis` (`project-page/application/project-page.queries.ts`) enfileira todos os arquivos pendentes; rota `POST /api/opportunities/:id/project/analysis`, botão no banner da página do projeto.
- **Situação da oportunidade:** `opportunityAnalysisStatus({ analyzed, pending, queued })` (`inventory/domain/analysis-status.ts`), com as contagens da consulta de `pg-opportunity.repository.ts`. A `add-analysis-progress` (não arquivada) acrescentou `queued` e a barra "X de Y analisados".
- **Cópias já existem na análise:** `AnalyzeFile.build` (`documents/application/analyze-file.use-case.ts`) não extrai de novo um conteúdo cujo hash já está indexado na oportunidade (`indexedWithHash`): grava o documento como `skipped` com "mesmo conteúdo do documento N", e a conciliação (`resolveDuplicates`) aponta o oficial. Não há chamada a modelo nem vetores nesse caminho.
- **Hash sob demanda:** `file.hash` só é calculado quando tamanho ou data mudam; a maioria dos arquivos nunca teve hash. `file.analyzed_hash` guarda o hash da última análise.
- **Planilha vigente:** `cost_study_selection` por `(opportunity_id, scope)`, gravada por `select-cost-study.use-case.ts` e pelo repositório de oportunidades (`DELETE` + `INSERT` numa transação).
- `TEMPLATES_DIR` já está na configuração (`templatesDir`).

## Goals / Non-Goals

**Goals:**
- Nenhuma análise entra na fila sem que o arquivo esteja anexado à proposta.
- Informar a situação de cada documento no momento do anexo, a partir do que já está no banco, sem esperar a análise.
- Reaproveitar o caminho de cópias da análise; nenhuma regra nova de duplicidade.

**Non-Goals:**
- Envio de arquivos do computador (upload) e anexo de arquivo de outra oportunidade.
- Gerar uma cópia preenchida da planilha-modelo; o modelo só fica registrado.
- Reaproveitar a análise de outra oportunidade (seria misturar dados; regra do domínio).
- Apagar análises de arquivos não anexados das pilotos ou retirar anexos em massa.

## Decisions

### 1. Anexo como tabela própria no módulo `inventory`

`proposal_document (opportunity_id, file_id, origin, attached_at)`, chave `(opportunity_id, file_id)`, `file_id` com `ON DELETE CASCADE`, `origin IN ('user', 'migration')`. Fica no módulo `inventory`, dono de `file` e do enfileiramento, porque o inventário precisa saber o que está anexado dentro da mesma transação em que decide a fila.

*Alternativa:* uma coluna `file.attached_at`. Rejeitada: mistura o resultado do inventário (o arquivo existe) com uma decisão do orçamentista, e o registro de origem e data ficaria espremido na tabela mais quente do sistema.

*Alternativa:* módulo novo `proposal-documents`. Rejeitada por ora: dependeria de portas de leitura de `file` e da fila só para repetir o que o inventário já faz; a capacidade da spec continua separada.

### 2. Inventário enfileira só anexados

`applyInventoryChange` continua marcando `analysis_status = 'pending'` em novos e alterados (o arquivo fica "a analisar se for anexado"). O filtro fica no próprio `applyInventoryChange`, na mesma transação: arquivo novo nunca está anexado e não entra em `toAnalyze`; o alterado só entra se houver linha em `proposal_document`. `file_event.queued` passa a refletir o que entrou de fato na fila. O primeiro inventário de uma pasta não enfileira nada. (O desenho inicial previa um `attachedAmong` no caso de uso; filtrar na gravação evita uma segunda consulta.)

### 3. Situação do anexo como regra pura de domínio

Função `attachmentStatus` em `inventory/domain/proposal-document.ts`, sem banco, com testes:

| Entrada (do banco) | Situação |
|---|---|
| `analysis_status = out_of_scope` | `out_of_scope`, motivo de `analysisScope` |
| `analysis_status = cloud_only` | `cloud_only` |
| tarefa `analyze_file` pendente / em execução | `queued` / `analyzing` |
| última tarefa falhou e não houve análise depois | `failed`, com o erro da tarefa |
| `analyzed`, documento com "mesmo conteúdo do documento N" | `same_content`, caminho do arquivo do documento N |
| `analyzed` | `analyzed`, `analyzed_at` |
| `pending` com análise anterior | `changed` (vai para a fila) |
| `pending` sem análise | `to_analyze` (vai para a fila) |

Mais uma informação independente: `alsoAnalyzedIn` (pastas de outras oportunidades ativas com `analyzed_hash` igual), só informativa. A situação aparece igual na resposta do anexo e na lista, então o texto da tela vem de um só lugar (`formatting.ts`).

### 4. Hash no anexo, com orçamento de tempo

Para dizer "mesmo conteúdo" e "também analisado em" no anexo, o arquivo precisa de hash. O caso de uso `AttachProposalDocuments` calcula o hash só dos arquivos que vão para a fila, locais, analisáveis e sem `hash`, em sequência, com orçamento de 20 s por pedido (configurável). Calculado, o hash é gravado em `file.hash` (o inventário já usa esse campo; nada muda nos originais). Com o hash, procura na mesma oportunidade um arquivo analisado com `analyzed_hash` igual e, em outras oportunidades ativas, para `alsoAnalyzedIn`.

O arquivo de mesmo conteúdo **entra na fila mesmo assim**: a tarefa passa pelo caminho de cópias já existente (sem extração nem vetores) e grava os documentos que apontam para o oficial, o que mantém a conciliação de duplicidade e a marca de "entregue" corretas. A resposta do anexo já diz `same_content`.

Arquivos que estouram o orçamento vão para a fila sem a conferência prévia; a própria análise detecta a cópia, e a lista passa a mostrar `same_content` quando a tarefa termina.

*Alternativa:* calcular o hash numa tarefa à parte antes de responder. Rejeitada: a resposta deixaria de informar a situação no anexo, que é o ponto do passo 4.

*Alternativa:* não enfileirar a cópia e gravar os documentos direto no anexo. Rejeitada: duplicaria a lógica de `AnalyzeFile` (classificação, família, conciliação) fora do módulo `documents`.

### 5. Retirada

`DELETE /api/opportunities/:id/proposal-documents/:fileId` apaga a linha e cancela a tarefa pendente pela chave `analysisTaskKey(fileId)` (`queue.cancelPending`), numa transação. Documentos e trechos já gravados ficam. Tarefa já em execução termina normalmente (a fila não interrompe execução).

### 6. Contagens pelos anexados

Na consulta da lista de oportunidades, `pending`, `changed_pending` e o denominador do andamento passam a contar só arquivos com linha em `proposal_document`; `analyzed` também, para que "Não analisada" signifique "nenhum documento anexado analisado". `queued` continua contando tarefas, que agora só existem para anexados (e para reanálises e cópias órfãs explícitas). `opportunityAnalysisStatus` não muda de assinatura.

### 7. Planilha-modelo

- **Arquivos:** `TEMPLATES_DIR/planilhas/*.xlsx|*.xlsm`, listados por `GET /api/cost-templates` (nome, tamanho, data). Fora do git, como os demais templates.
- **Registro:** `cost_study_template (opportunity_id, scope, file_name, selected_at)`, chave `(opportunity_id, scope)`. O nome é conferido contra a listagem, sem caminho, para não aceitar `..`.
- **Rotas:** `PUT /api/opportunities/:id/cost-template { scope, fileName }` e `DELETE /api/opportunities/:id/cost-template?scope=`.
- **Substituição:** a gravação da seleção vigente (`pg-opportunity.repository.ts`, mesma transação do `DELETE`/`INSERT` de `cost_study_selection`) apaga o modelo do escopo. Escolher modelo com vigente já indicado é recusado com mensagem.
- **Uso:** o modelo não é lido nem extraído; o dashboard continua dependendo de planilha vigente extraída.

### 8. Tela

- **Bloco "Preparação da proposta"**, no topo da página do projeto, com dois passos:
  1. "Planilha da proposta": vigente, ou "N versões na pasta · indicar vigente", ou escolha de modelo;
  2. "Documentos da proposta": "N anexados · X analisados · Y na fila", com "Anexar documentos".
- **Seção "Documentos da proposta":** tabela por seção da pasta, com situação, data do anexo e "Retirar" com confirmação na linha.
- **Diálogo "Anexar documentos":**
  - usa `GET /api/opportunities/:id/files` (já existe) acrescido de `attached` e `status`;
  - mostra uma árvore aninhada de pastas e subpastas (ex.: `8 - Cotações e Contratos` › `Contratos` › `Capital GEO`), montada no cliente a partir do caminho relativo dos arquivos, sem rota nova; as pastas começam recolhidas, mostram o total de arquivos que contêm e listam as subpastas antes dos arquivos, em ordem numérica (`2 - …` antes de `10 - …`);
  - caixa de seleção em cada pasta, de qualquer nível, que escolhe a pasta e as subpastas, com estado parcial quando só parte está escolhida; a busca por nome mostra só os ramos com arquivos encontrados, expandidos, e com busca ativa a caixa da pasta escolhe só os arquivos encontrados (o estado da caixa considera o mesmo recorte; a escolha feita antes da busca é mantida); situação por arquivo; os já anexados ficam marcados e desabilitados;
  - depois de anexar, mostra o resumo por situação.
- **Atualização automática** a cada 5 s enquanto houver anexo em `queued` ou `analyzing`, como em `add-analysis-progress`.
- **Banner** "Oportunidade ainda não analisada": sai o "Iniciar análise" e entra "Anexar documentos".
- **Página Oportunidades:** a frase de abertura passa a dizer que só os documentos anexados são analisados.
- **Estilo:** componentes e variáveis do Broadsheet (`Prototipagem/_ds`), sem valores fixos.

## Risks / Trade-offs

- **[Anexar uma pasta grande no G: demora]** → orçamento de 20 s para o hash; o restante vai para a fila sem conferência prévia e a cópia é detectada na análise. A tela mostra "Conferindo conteúdo…" durante o pedido.
- **[Pilotos com ~2 mil anexos na carga inicial]** → a lista agrupa por seção e começa recolhida; retirar continua possível. Preservar é mais barato que reanalisar.
- **[Arquivo fora da proposta com informação útil]** → a consulta e o preenchimento só enxergam o que foi analisado; a página orienta a anexar, e a seção Documentos-fonte mostra o que não está anexado.
- **[Testes que esperam fila no primeiro inventário]** (`inventory.test.ts`, `root-folder-removal.test.ts`, `api.test.ts`, `project-page.test.ts`) → ajustados nesta mudança: o primeiro inventário passa a não enfileirar nada, e os testes de análise anexam antes.
- **[Mudanças em aberto na mesma capacidade]** → `add-native-folder-browse`, `add-analysis-progress` e `add-root-folder-management` são arquivadas antes de aplicar esta.

## Migration Plan

1. **Migração `0014_proposal_documents.sql`:**
   - cria `proposal_document` e `cost_study_template`;
   - carga inicial com `origin = 'migration'`: arquivos não removidos com `analyzed_at` não nulo;
   - cancela as tarefas `analyze_file` pendentes de arquivos sem linha em `proposal_document` (pelo `fileId` da tarefa), com o motivo em `error`; também as `running` com `locked_until` vencido, que a fila retomaria como pendentes. Na base de desenvolvimento eram cerca de 9 mil tarefas, quase todas da carga da `004-2026`; a decisão do orçamentista foi cancelá-las em vez de anexar tudo o que estava na fila.
2. **Implantação:** subir a API e o trabalhador novos depois da migração. Tarefas em execução terminam normalmente; o arquivo delas fica com análise, mas sem anexo, até o orçamentista anexá-lo.
3. **Reversão:** voltar o código anterior. As tabelas novas podem ficar, porque o código antigo as ignora e volta a enfileirar tudo no próximo inventário. Para remover, `DROP TABLE proposal_document, cost_study_template`.

## Open Questions

- **Nome e conteúdo da planilha-modelo em branco:** a equipe ainda vai fornecer o arquivo, como a ficha 06.06B. A funcionalidade fica pronta com a pasta vazia, mostrando o aviso de nenhum modelo fornecido.
