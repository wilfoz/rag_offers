# Tasks

## 1. Grafo de imports, métricas e regras que já valem

- [ ] 1.1 Criar `backend/scripts/import-graph.mjs` (grafo de imports com o compilador TypeScript, classificação por módulo e camada; ver design, "Teste de arquitetura") e verificar com um teste em `backend/test/architecture/import-graph.test.ts` que reconhece import estático, `import type`, `export ... from`, `import()` dinâmico e `@rag-ofertas/spreadsheets`
- [ ] 1.2 Criar `backend/scripts/architecture-metrics.mjs` e o comando `npm run architecture-metrics -w backend`; verificar que a saída por módulo reproduz a medição de 16/12/2026 (por exemplo, `shared` com D 0,83 e `proposal-assembly` com D 0,04) e guardar a saída como linha de base para a tarefa 6.2; guardar também, para a tarefa 6.3, as respostas da API da página do projeto e de uma consulta de exemplo nas três pilotos (em `data/saida`, fora do git)
- [ ] 1.3 Criar `backend/test/architecture/dependency-rules.test.ts` com as regras 1 (domínio sem NestJS, `pg`, sistema de arquivos e outras camadas, com exceção temporária e comentada para `proposal-assembly/domain/revision.ts`, retirada na tarefa 3.2) e 6 (LangChain só no `model-gateway`); verificar que passam e que uma violação inserida de propósito numa cópia temporária faz o teste falhar com arquivo, import e regra

## 2. Porta de transação

- [ ] 2.1 Criar `shared/application/unit-of-work.port.ts` (`UnitOfWork`, `UNIT_OF_WORK`, `TransactionContext` opaco) e `shared/database/pg-unit-of-work.ts` (`PgUnitOfWork`, `sqlOf`); apagar `shared/database/unit-of-work.ts` e atualizar `database.module.ts`; verificar com `npm run typecheck -w backend`
- [ ] 2.2 Trocar os imports dos quatro casos de uso e das portas de `inventory` e `documents` para a porta nova, e nos repositórios trocar `tx.query`/`insertRows(tx, ...)` por `sqlOf(tx)`; atualizar `backend/test/modules/inventory/proposal-documents.test.ts`; verificar com a verificação de tipos e os testes de `inventory` e `documents` com banco
- [ ] 2.3 Acrescentar ao teste de arquitetura a regra 2 (aplicação sem infraestrutura, apresentação, composição, `shared/database`, `shared/infrastructure`, `cli` nem raiz) e verificar que passa

## 3. Domínio de `proposal-assembly`

- [ ] 3.1 Mover `Change` para `proposal-assembly/domain/revision.ts`; `application/ports.ts` importa e reexporta o tipo; verificar com a verificação de tipos e os testes de `proposal-assembly`
- [ ] 3.2 Retirar a exceção da tarefa 1.3 e verificar que a regra 1 continua passando

## 4. Utilitários de consulta compartilhados

- [ ] 4.1 Mover `toVectorLiteral` para `shared/database/vector-literal.ts` e atualizar `documents`, `knowledge-search` e `project-page`; verificar com os testes de `knowledge-search` e `project-page` e com uma consulta à base pela tela Consulta
- [ ] 4.2 Mover `currentWorkbook` e `WorkbookRef` para `shared/database/current-workbook.query.ts` e atualizar `climate`, `project-page` e `proposal-dashboard`; verificar com os testes de `climate`, `project-page` e `proposal-dashboard`
- [ ] 4.3 Acrescentar ao teste de arquitetura a regra 3 (nenhuma infraestrutura importa a de outro módulo) e verificar que passa

## 5. Pontos de entrada de linha de comando

- [ ] 5.1 Mover `load-initial-base`, `compare-providers`, `mark-templates` e `assemble-proposal` para `backend/src/cli/`, ajustar os imports relativos e os caminhos em `backend/package.json`, e atualizar `provider-comparison.test.ts`; verificar com `npm run build:backend` e com a ajuda de cada comando (`npm run assemble-proposal -w backend` sem argumentos deve recusar com "Informe --opportunity <id>")
- [ ] 5.2 Acrescentar ao teste de arquitetura as regras 4 (nada em `modules/` ou `shared/` importa `cli/` ou a raiz) e 5 (grafo de módulos sem ciclos) e verificar que passam
- [ ] 5.3 Atualizar a linha do `backend/` em `CLAUDE.md` (pasta `src/cli/` e teste de arquitetura em `test/architecture/`) e registrar a mudança em `docs/roteiro-de-mudancas.md`; verificar que os caminhos citados existem

## 6. Verificação

- [ ] 6.1 Rodar `npm run typecheck`, a suíte completa (`npm test`: pacote, backend com banco e frontend) e `openspec validate --all`; tudo passa
- [ ] 6.2 Rodar `npm run architecture-metrics -w backend` e comparar com a linha de base da tarefa 1.2: `shared/database` sem dependentes de `application`, nenhuma aresta entre infraestruturas de módulos diferentes, nenhum módulo dependendo da raiz da aplicação; registrar os valores de D antes e depois, por módulo, numa seção "Medição" no `design.md` desta mudança
- [ ] 6.3 Com API e trabalhador no ar, conferir nas três oportunidades-piloto (`2026-050 - LT - ENGIE - Asa Branca`, Lote 04 e Lote 02 de `004-2026`) que o dashboard mostra os valores de `data/pilot-control-values.json` (linhas, tensão, extensão, torres, peso, custo, venda e custo por km), e que a página do projeto (com o histórico climático e a busca por trechos) e a tela Consulta mostram o mesmo conteúdo, com fonte, que mostravam antes da mudança
- [ ] 6.4 Rodar um inventário e a análise de um documento anexado numa piloto (caminho com transação) e confirmar pelo hash e pela data de modificação que os arquivos originais das pastas de propostas não foram alterados

## Workflow follow-up

- Arquivar a mudança com `/opsx:archive` depois da revisão.
