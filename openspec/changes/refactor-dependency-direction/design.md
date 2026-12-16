# Design

## Context

As camadas do backend foram definidas na `refactor-english-clean-architecture` (ver o `design.md` arquivado, seção "Backend em camadas"). Os desvios a corrigir estão em `proposal.md`, seção Why.

O estado atual relevante:

- `shared/database/unit-of-work.ts` exporta `TransactionContext` (= `SqlExecutor`, de `database.ts`), a interface `UnitOfWork`, o token `UNIT_OF_WORK` e a classe `PgUnitOfWork`, que recebe `Database`. Importam esse arquivo: quatro casos de uso (`documents/analyze-file`, `inventory/proposal-documents`, `inventory/root-folder-removal`, `inventory/run-inventory`), as portas de `documents` e `inventory`, cinco repositórios dessas duas infraestruturas e `database.module.ts`. Os repositórios chamam `tx.query(...)` e `insertRows(tx, ...)` diretamente, em cerca de 30 pontos.
- `shared/application/` já tem uma porta (`output-store.port.ts`). Esse é o lugar das portas compartilhadas.
- `toVectorLiteral` é uma função pura de serialização para o pgvector. `currentWorkbook(db, opportunityId, scope)` é uma consulta SQL sobre `cost_study_selection`, `extraction` e `file`, tabelas que não pertencem a `climate`.
- Os quatro scripts de linha de comando ficam em `modules/*/infrastructure/cli/` e são chamados pelo `backend/package.json` por `dist/modules/.../cli/*.js`. `provider-comparison.test.ts` importa `freshPath` e `parseProviders` do script `compare-providers`.
- O pacote `typescript` já é dependência de desenvolvimento do backend, e o vitest lê `test/**/*.test.ts`.

## Goals / Non-Goals

**Goals:**
- Nenhuma camada `application` importa `shared/database`, nem direta nem indiretamente pelo token de transação.
- Nenhum módulo importa a infraestrutura de outro módulo nem a raiz da aplicação; o grafo de módulos fica sem ciclos.
- As regras ficam verificadas por teste, não só documentadas.

**Non-Goals:**
- Mudar o pacote `@rag-ofertas/spreadsheets`, nem o uso que os domínios fazem dele (D 0,96 na medição; o pacote é cópia sem edição e muda pouco).
- Reduzir o D das camadas de domínio, de `shared/errors` ou das composições (`*.module.ts`): nesses casos o valor alto é esperado.
- Dar mais portas a `project-page` e `documents` (D ≈ 0,47). Isso só vale se esses módulos crescerem, e fica para uma mudança própria.
- Medir o frontend.

## Decisions

### Porta de transação em `shared/application`, com contexto opaco

`shared/application/unit-of-work.port.ts` passa a ter `UnitOfWork`, `UNIT_OF_WORK` e `TransactionContext`. `TransactionContext` vira um tipo opaco (marcado com `unique symbol`): a aplicação só o repassa às portas, sem saber o que ele contém.

`shared/database/pg-unit-of-work.ts` fica com `PgUnitOfWork`, que entrega à função da transação o cliente como `TransactionContext`. Uma função `sqlOf(tx: TransactionContext): SqlExecutor` desfaz a marcação. Os repositórios trocam `tx.query(...)` por `sqlOf(tx).query(...)`. `unit-of-work.ts` deixa de existir.

- *Alternativa: só mover o token e manter `TransactionContext = SqlExecutor` com `import type`.* Seria menos edição, já que o import de tipo some na compilação. Foi descartada porque as portas da aplicação continuariam descrevendo a transação como "algo que executa SQL", e o teste de arquitetura precisaria de uma exceção para `import type` de `shared/database`.
- *Alternativa: declarar uma interface `query()` na própria porta.* Foi descartada pelo mesmo motivo: o conceito de SQL passaria para a camada de aplicação.

### `Change` no domínio de `proposal-assembly`

`Change` passa para `domain/revision.ts`, que é onde ele é produzido (`compareFields`). `application/ports.ts` importa o tipo de lá e o reexporta, para não mudar quem já importa da porta.

### Utilitários de consulta em `shared/database`

`toVectorLiteral` vai para `shared/database/vector-literal.ts`, e `currentWorkbook` (com o tipo `WorkbookRef`) para `shared/database/current-workbook.query.ts`. Os dois são detalhes de SQL usados por mais de um módulo, e `shared/database` só é importado por infraestrutura, o que o teste passa a garantir.

- *Alternativa: `currentWorkbook` atrás de uma porta do `cost-extraction`, dono da extração.* Seria o desenho mais rigoroso, mas exigiria uma porta e uma ligação entre módulos para uma consulta de uma linha usada só por leitores SQL. Pode ser revisto se a regra de planilha vigente ficar mais complexa.
- *Alternativa: `shared/infrastructure`.* Essa pasta guarda adaptadores de arquivo (`docx`, `output`); a consulta fica junto de `insertRows`, que é do mesmo tipo.

### Scripts de linha de comando em `backend/src/cli/`

Os quatro scripts passam para `backend/src/cli/<nome>.ts`. São pontos de entrada, como `main.ts` e `worker.ts`, e é natural que montem a aplicação inteira. Os nomes dos comandos (`npm run compare-providers` etc.) não mudam; mudam só os caminhos em `dist/`. Os dois scripts que não importam `AppModule` (`load-initial-base` e `mark-templates`) vão junto, para que todo ponto de entrada fique no mesmo lugar.

`parseProviders` e `freshPath` continuam exportados por `cli/compare-providers.ts`, e o teste passa a importar do caminho novo.

### Teste de arquitetura com o compilador TypeScript

Um construtor de grafo de imports, `backend/scripts/import-graph.mjs`, lê `backend/src` com `ts.createSourceFile`. Ele resolve os imports relativos (estáticos, `export ... from` e `import()` dinâmico), inclui `import type` e classifica cada arquivo por módulo e por camada (`domain`, `application`, `infrastructure`, `presentation`, composição na raiz do módulo, `shared/<pasta>`, `cli`, raiz da aplicação). Duas partes usam o mesmo construtor:

- `backend/test/architecture/dependency-rules.test.ts`, com uma verificação por regra:
  1. `domain` (dos módulos e `shared/domain`) importa só domínio, `@rag-ofertas/spreadsheets` e bibliotecas sem efeito externo; não importa `@nestjs/*`, `pg`, `node:fs`, `node:fs/promises` nem outra camada.
  2. `application` não importa `infrastructure`, `presentation`, composição, `shared/database`, `shared/infrastructure`, `cli` nem a raiz da aplicação.
  3. A `infrastructure` de um módulo não importa a `infrastructure` de outro.
  4. Nenhum arquivo em `modules/` ou `shared/` importa `cli/` ou a raiz da aplicação (`app.module`, `worker.module`, `http-app`, `main`, `worker`).
  5. O grafo entre módulos (sem `shared`, `config`, `cli` e raiz) não tem ciclos.
  6. `@langchain/*` só aparece em `modules/model-gateway`.

  Cada falha lista o arquivo, o import e a regra violada.
- `backend/scripts/architecture-metrics.mjs` (comando `npm run architecture-metrics -w backend`) imprime Ca, Ce, I, A e D por módulo e por camada. Ele usa a definição de A da medição de 16/12/2026: contratos (interfaces ou tipos com métodos, e classes abstratas) sobre contratos mais elementos concretos (classes concretas e funções exportadas).

- *Alternativa: `dependency-cruiser` ou `eslint-plugin-boundaries`.* Seriam uma dependência nova, com configuração própria, para seis regras que cabem em um teste curto. Foram descartadas.
- *Alternativa: verificar por expressão regular nos imports.* Foi descartada: deixa passar `import()` dinâmico e reexportações, e não resolve caminhos relativos.

## Risks / Trade-offs

- [Conflito com as mudanças em andamento, que editam os mesmos casos de uso e repositórios de `inventory` e `documents`] → Implementar depois que `add-proposal-documents`, `add-root-folder-management` e `add-analysis-progress` estiverem com o código fechado. O teste de arquitetura pega qualquer import antigo de `unit-of-work.js` que reapareça.
- [Esquecer um `sqlOf(tx)` e chamar `tx.query` direto] → O tipo opaco não tem `query`, então a verificação de tipos falha.
- [O teste de arquitetura ficar rígido demais para casos legítimos] → As regras estão numa lista no próprio teste. Uma exceção nova tem de vir com justificativa num comentário e ser registrada numa mudança OpenSpec.
- [Os caminhos em `dist/` dos scripts mudam] → Só o `package.json` os referencia; os comandos `npm run` são os mesmos.

## Migration Plan

Não há migração de banco nem de dados. A ordem segue `tasks.md`: primeiro o teste de arquitetura, que falha com os desvios atuais, depois cada correção, até ele passar. Para desfazer, basta reverter o commit; nada fora do código muda.

## Medição

`npm run architecture-metrics -w backend` antes da mudança (reproduz a medição de 16/12/2026) e depois dela, em 16/12/2026. Ca e Ce contam arquivos; D = |A + I − 1|. As saídas completas ficam em `data/saida/refactor-dependency-direction/` (fora do git).

Por módulo:

| Módulo | D antes | D depois | Ca antes → depois | Ce antes → depois |
|---|---|---|---|---|
| `shared` | 0,83 | 0,84 | 87 → 88 | 4 → 4 |
| `model-gateway` | 0,73 | 0,73 | 20 → 20 | 2 → 2 |
| `project-page` | 0,48 | 0,48 | 12 → 12 | 6 → 6 |
| `documents` | 0,46 | 0,43 | 19 → 17 | 12 → 12 |
| `supplier-quotes` | 0,43 | 0,43 | 3 → 3 | 3 → 3 |
| `inventory` | 0,26 | 0,26 | 12 → 12 | 18 → 18 |
| `offer-control` | 0,18 | 0,18 | 3 → 3 | 7 → 7 |
| `climate` | 0,17 | 0,02 | 3 → 1 | 7 → 8 |
| `proposal-dashboard` | 0,09 | 0,09 | 1 → 1 | 4 → 4 |
| `knowledge-search` | 0,09 | 0,01 | 1 → 2 | 9 → 8 |
| `opportunity-forms` | 0,08 | 0,08 | 3 → 3 | 7 → 7 |
| `rfp-analysis` | 0,07 | 0,07 | 3 → 3 | 10 → 10 |
| `cost-extraction` | 0,05 | 0,13 | 3 → 4 | 10 → 9 |
| `proposal-assembly` | 0,04 | 0,17 | 3 → 5 | 10 → 9 |
| `cli` (novo) | — | 0,00 | — → 0 | — → 4 |

Sem mudança: `config` (1,00), pacote de planilhas (0,96), `health` (0,50) e raiz da aplicação (0,29).

Critérios da tarefa 6.2:

- Nenhuma camada `application` importa `shared/database` (regra 2). `shared/application` passou de 2 para 17 dependentes, com a porta de transação.
- Nenhuma aresta entre infraestruturas de módulos diferentes (regra 3). `climate/infrastructure` caiu de Ca 3 para 1, e `documents/infrastructure` de 3 para 1.
- Só `cli` depende da raiz da aplicação; o grafo de módulos não tem ciclos (regras 4 e 5).

Leitura dos aumentos de D:

- `proposal-assembly` (0,04 → 0,17) e `cost-extraction` (0,05 → 0,13): os scripts de linha de comando saíram de dentro deles e passaram a importá-los de `cli/`. Com isso, Ca sobe (os scripts contam como dependentes) e Ce desce (os imports dos scripts deixam de contar como saída do módulo). I diminui sem que A mude. É o efeito de os pontos de entrada saírem do módulo, não um desvio novo.
- `shared/database` (0,67 → 0,78 por camada): ganhou `sqlOf`, `toVectorLiteral` e `currentWorkbook`, que são funções concretas usadas por várias infraestruturas. É o lugar previsto para eles na decisão "Utilitários de consulta em `shared/database`".
- `shared` (0,83 → 0,84): continua no valor esperado para uma pasta de base estável e concreta, como previsto em Non-Goals.

Além do previsto em Decisions: a porta `TaskQueue` (`shared/queue/application`) também recebia o `SqlExecutor` de `shared/database` e passou a receber o `TransactionContext`. O tipo `WorkbookRef` ficou em `shared/domain/value-source.ts`, que já o tinha, e não em `shared/database`: lá ele faria a porta de `climate` importar o banco.
