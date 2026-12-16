# Proposal

## Why

A medição da distância da sequência principal (D = |A + I − 1|, de Robert C. Martin), feita em 16/12/2026 sobre o backend, mostrou que as camadas `application` estão bem posicionadas (D ≤ 0,14), mas encontrou quatro pontos em que a dependência aponta para o lado errado da clean architecture adotada na `refactor-english-clean-architecture`:

- A porta `UnitOfWork` e o token `UNIT_OF_WORK` estão no mesmo arquivo que a implementação `PgUnitOfWork` (`shared/database/unit-of-work.ts`). Os casos de uso de `inventory` e `documents` que importam o token carregam junto `Database` e o `pg`, e o tipo `TransactionContext` das portas é o `SqlExecutor` do banco.
- O domínio de `proposal-assembly` importa o tipo `Change` da própria camada de aplicação (`domain/revision.ts` → `application/ports.ts`).
- Os módulos usam a infraestrutura uns dos outros: `toVectorLiteral` (de `documents`) é usado por `knowledge-search` e `project-page`, e `currentWorkbook` (de `climate`) por `project-page` e `proposal-dashboard`.
- Os scripts de linha de comando `compare-providers` e `assemble-proposal` ficam dentro dos módulos e importam `AppModule`. Com isso, `knowledge-search` e `proposal-assembly` formam ciclos com a raiz da aplicação.

Nada impede hoje que desvios assim voltem. A regra de camadas está só no `CLAUDE.md` e no design da refatoração anterior.

A mudança não atende a um passo do workflow do levantamento: é manutenção da arquitetura.

## What Changes

- Porta de transação em `shared/application`: `UnitOfWork`, `UNIT_OF_WORK` e um `TransactionContext` opaco, sem tipo do banco. A implementação `PgUnitOfWork` e o acesso ao SQL da transação ficam em `shared/database`.
- Tipo `Change` movido para o domínio de `proposal-assembly`; a porta passa a importá-lo de lá.
- `toVectorLiteral` e `currentWorkbook` movidos para `shared/database`, como utilitários de consulta compartilhados. Nenhum módulo importa a infraestrutura de outro.
- Scripts de linha de comando (`load-initial-base`, `compare-providers`, `mark-templates`, `assemble-proposal`) movidos para `backend/src/cli/`, ao lado de `main.ts` e `worker.ts`. Os nomes dos comandos `npm run` não mudam.
- Teste de arquitetura no backend que falha quando uma regra de dependência é violada: domínio sem NestJS, `pg`, sistema de arquivos e camadas externas; aplicação sem infraestrutura, apresentação nem banco; nenhum módulo importa a infraestrutura de outro nem a raiz da aplicação; grafo de módulos sem ciclos; LangChain só no `model-gateway`.
- Script de medição das métricas de Martin (Ca, Ce, I, A, D) por módulo e por camada, para repetir a medição e comparar.
- Comportamento observável sem mudança: mesmas rotas, mesmos dados, mesmos comandos.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

Nenhuma: os requisitos não mudam (mudança só de implementação; `skip_specs`).

## Impact

- Backend: `shared/database`, `shared/application`, `modules/inventory` e `modules/documents` (portas, casos de uso e repositórios que usam transação), `modules/proposal-assembly` (domínio e portas), `modules/knowledge-search`, `modules/project-page`, `modules/proposal-dashboard` e `modules/climate` (infraestrutura), e os quatro scripts de linha de comando.
- `backend/package.json`: caminhos dos scripts `load-initial-base`, `compare-providers`, `mark-templates` e `assemble-proposal`, e o comando novo de métricas.
- Testes que importam os caminhos movidos (`proposal-documents.test.ts`, `provider-comparison.test.ts`) e o teste de arquitetura novo.
- Documentação: `CLAUDE.md` (estrutura do `backend/`) e `docs/roteiro-de-mudancas.md`.
- Depende de `refactor-english-clean-architecture` (arquivada), que definiu as camadas. Deve ser implementada depois de `add-proposal-documents`, `add-root-folder-management` e `add-analysis-progress` fecharem o código, porque essas mudanças, em andamento, alteram os casos de uso de `inventory` e `documents` que usam a transação.
