# Tasks

## 1. Pacote de planilhas

- [x] 1.1 Renomear `packages/planilhas` para `packages/spreadsheets` (`@rag-ofertas/spreadsheets`) e atualizar os workspaces, sem alterar `src/lib`
- [x] 1.2 Reescrever `src/extracao` como `src/extraction` em inglês, com a API pública do design
- [x] 1.3 Reescrever o mapa como `maps/calculo-lt.json` (versão 2.0.0) com o esquema e as chaves em inglês
- [x] 1.4 Renomear os testes e a ajuda de teste (`tests/synthetic-workbook.ts`) e manter todos os casos passando
- [x] 1.5 Atualizar `ORIGEM.md` com os novos caminhos

## 2. Backend

- [x] 2.1 Reescrever as migrações 0001 a 0006 com o esquema em inglês
- [x] 2.2 Reorganizar em `config`, `shared` (banco e fila) e `modules` (inventory, cost-extraction, offer-control), com camadas domain, application, infrastructure e presentation
- [x] 2.3 Rotas e JSON da API em inglês (camelCase), conforme o contrato
- [x] 2.4 Tipos de tarefa, valores enumerados e variáveis de ambiente em inglês
- [x] 2.5 Reescrever os testes com os nomes novos, com os testes de domínio sem banco, e manter todos os casos passando

## 3. Frontend

- [x] 3.1 Reorganizar em `core`, `features` e `shared`, com nomes de arquivo, classes, seletores e rotas em inglês
- [x] 3.2 Consumir o contrato novo da API e mapear os valores enumerados para os rótulos em português
- [x] 3.3 Manter os textos da tela e todos os testes passando

## 4. Infraestrutura e documentação

- [x] 4.1 Atualizar `docker-compose.yml`, Dockerfiles, `.env.example` e o `.env` local (só os nomes das variáveis)
- [x] 4.2 Atualizar `CLAUDE.md` (convenção de código em inglês e estrutura), `README.md` e os caminhos de código citados em `docs/`
- [x] 4.3 Recriar o banco de desenvolvimento e refazer inventário, vigentes dos pilotos, extrações e importação do Controle de Ofertas

## 5. Verificação

- [x] 5.1 Rodar a verificação de tipos e a suíte completa (pacote, backend com banco, frontend)
- [x] 5.2 Conferir no Docker as rotas novas com os pilotos (extração e Controle de Ofertas)
- [x] 5.3 Conferir que não restam identificadores em português fora de comentários, textos da interface, mensagens e dados
