# Tasks

## 1. Banco e domínio

- [x] 1.1 Migração `0014_proposal_documents.sql`: tabelas `proposal_document` e `cost_study_template` e carga inicial (`origin = 'migration'`) dos arquivos com análise e cancelamento das tarefas `analyze_file` pendentes de arquivos não anexados; teste com banco que confere a carga numa base com arquivo analisado, arquivo na fila e arquivo nunca analisado
- [x] 1.2 Regra `attachmentStatus` em `inventory/domain/proposal-document.ts` (tabela do design, decisão 3), com testes de domínio sem banco para cada situação, inclusive falha da tarefa e erro de leitura

## 2. Inventário só com anexados

- [x] 2.1 `applyInventoryChange` devolve em `toAnalyze` só os anexados (arquivo novo nunca está anexado); `file_event.queued` reflete a fila real; teste com banco: primeiro inventário não enfileira nada, anexado alterado é reenfileirado e novo não anexado fica pendente sem tarefa
- [x] 2.2 Contagens da lista de oportunidades (`pending`, `changed_pending`, `analyzed` e denominador do andamento) só com anexados; teste com banco de uma oportunidade nova com arquivos e nenhum anexo ("Não analisada", 0 a analisar)
- [x] 2.3 Ajustar os testes que esperavam fila no primeiro inventário (`inventory.test.ts`, `root-folder-removal.test.ts`, `api.test.ts`, `project-page.test.ts`), anexando antes onde a análise é o objeto do teste; `npm test -w backend` passa

## 3. Anexar e retirar

- [x] 3.1 Caso de uso `AttachProposalDocuments`: confere oportunidade e arquivos (recusa outra oportunidade; recusa removido e anexa os demais), calcula o hash dos que vão para a fila com orçamento de 20 s, procura mesmo conteúdo na oportunidade e em outras ativas, grava os anexos e enfileira numa transação; testes com banco para cada cenário de "Situação da análise do anexo"
- [x] 3.2 Caso de uso de retirada: apaga o anexo e cancela a tarefa pendente; documentos e trechos ficam; teste com banco
- [x] 3.3 Consulta da lista de anexos com situação, `alsoAnalyzedIn` e erro da última tarefa; `GET /api/opportunities/:id/files` ganha `attached` e `status`
- [x] 3.4 Rotas `GET/POST /api/opportunities/:id/proposal-documents` e `DELETE /api/opportunities/:id/proposal-documents/:fileId`, com DTOs e mensagens em português; teste de API
- [x] 3.5 Retirar `startAnalysis`, a rota `POST /api/opportunities/:id/project/analysis` e `pendingFiles` do módulo `project-page`, com os testes correspondentes; `npm run typecheck -w backend` passa

## 4. Planilha-modelo

- [x] 4.1 Listagem de `TEMPLATES_DIR/planilhas/` (`GET /api/cost-templates`), com pasta ausente ou vazia devolvendo lista vazia; teste com pasta temporária
- [x] 4.2 `PUT /api/opportunities/:id/cost-template` (nome conferido contra a listagem, recusa com vigente indicado) e `DELETE`; a gravação da vigente apaga o modelo do escopo na mesma transação; testes com banco, inclusive lote de estudo de leilão e modelo apagado da pasta
- [x] 4.3 Rota `GET /api/opportunities/:id/proposal-workbook`, usada pela página do projeto, devolve a planilha da proposta por escopo (vigente, versões sem vigente, modelo com aviso de não encontrado, ou nenhuma)

## 5. Tela

- [x] 5.1 Tipos e serviço da API (anexos, situação, modelos); textos das situações em `shared/formatting/formatting.ts`; sai `startAnalysis`
- [x] 5.2 Bloco "Preparação da proposta" na página do projeto (planilha da proposta e resumo dos anexos), com escolha de modelo; teste da página com vigente, sem vigente, com modelo e sem modelos fornecidos
- [x] 5.3 Seção "Documentos da proposta" com situação, retirada confirmada na linha e atualização a cada 5 s enquanto houver anexo na fila; teste da página
- [x] 5.4 Diálogo "Anexar documentos": árvore por pasta, busca, seleção de pasta inteira, já anexados desabilitados, "Conferindo conteúdo…" e resumo por situação após anexar; teste do diálogo
- [x] 5.5 Banner da oportunidade não analisada com "Anexar documentos" no lugar de "Iniciar análise"; Documentos-fonte com a marca de anexado; frase de abertura da página Oportunidades; `npm test -w frontend` e `npm run typecheck -w frontend` passam
- [x] 5.6 Diálogo "Anexar documentos" com árvore aninhada de pastas e subpastas: expandir e recolher por nível, total de arquivos por pasta, pasta inteira em qualquer nível com estado parcial, busca que expande os ramos encontrados; testes da árvore e do diálogo; `npm test -w frontend` e `npm run typecheck -w frontend` passam
- [x] 5.7 Com busca ativa, a caixa de pasta inteira escolhe e conta só os arquivos encontrados na busca (o estado da caixa segue o mesmo recorte); a escolha feita antes da busca é mantida; testes da regra e do diálogo

## 6. Documentação

- [x] 6.1 Atualizar `docs/levantamento-requisitos.md` (passos 2, 6 e 7 do workflow), `docs/roteiro-de-mudancas.md` (nova linha e situação) e o README (pasta `templates/planilhas/`); `openspec validate --all` passa

## 7. Verificação nas oportunidades-piloto

- [ ] 7.1 Aplicar a migração na base de desenvolvimento e conferir que os arquivos analisados da `2026-050 - LT - ENGIE - Asa Branca` e da `004-2026` aparecem como anexados "Já analisado", que a fila pendente de não anexados foi cancelada e que nenhuma tarefa `analyze_file` nova entrou
- [ ] 7.2 Na ENGIE, anexar um arquivo já analisado, uma cópia idêntica de `4 - Documentos da Proposta` de um arquivo de `5 - Proposta Entregue` e um DWG, e conferir as situações informadas e que só a cópia entra na fila, sem extração nem vetores
- [ ] 7.3 Repetir o inventário da pasta e conferir que nenhum arquivo não anexado entra na fila
- [ ] 7.4 No Lote 04 da `004-2026`, indicar a planilha da proposta e conferir o bloco por lote; com um modelo de teste em `templates/planilhas/`, escolher o modelo numa oportunidade sem planilha e conferir que o dashboard continua indisponível
- [ ] 7.5 Conferir que os arquivos originais das pilotos não foram alterados (tamanho, data de modificação e hash iguais aos do inventário)

## Workflow follow-up

- Arquivar `add-native-folder-browse`, `add-analysis-progress` e `add-root-folder-management` antes de aplicar esta mudança.
- Fazer a troca de caminho da `BRA-2026` para o G: só com esta mudança no ar.
- Fornecer a planilha-modelo em branco em `templates/planilhas/` (equipe).
