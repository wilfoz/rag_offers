# Proposal

## Why

O código das três primeiras mudanças foi escrito com identificadores em português (classes, funções, arquivos, tabelas, colunas, rotas e chaves do mapa de extração). A equipe decidiu (28/11/2026) que o código segue o padrão de mercado: identificadores em inglês e clean architecture. Comentários, especificações, mudanças OpenSpec, documentação e textos da interface continuam em português.

## What Changes

- Identificadores, nomes de arquivo e de pasta em inglês no backend, no frontend e no pacote de planilhas, exceto o código copiado do painel atual (`src/lib`), que não pode ser editado.
- Pacote `packages/planilhas` → `packages/spreadsheets` (`@rag-ofertas/spreadsheets`); `src/extracao` → `src/extraction`; mapa `mapas/calculo-lt.json` → `maps/calculo-lt.json`, com chaves em inglês (os rótulos da planilha, em espanhol, não mudam).
- Backend em camadas por módulo (domain, application, infrastructure, presentation), com casos de uso que dependem de portas e não do PostgreSQL nem do NestJS.
- Esquema do banco em inglês: as migrações 0001 a 0006 são reescritas e o banco de desenvolvimento é recriado (não há produção).
- Rotas e JSON da API em inglês (JSON em camelCase); valores enumerados em inglês (situações, categorias, tipos de ocorrência).
- Variáveis de ambiente e caminhos de montagem em inglês (`/data/proposals`, `/data/templates`, `/data/output`).
- Comportamento observável sem mudança: mesmas regras, mesmas telas, mesmos textos para o usuário.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

Nenhuma: os requisitos não mudam (mudança só de implementação; `skip_specs`).

## Impact

- Todo o código de `backend/`, `frontend/` e `packages/planilhas` (exceto `src/lib`).
- Banco de desenvolvimento recriado; refazer inventário, extrações, indicação de vigentes e importação do Controle de Ofertas.
- `.env` local: as variáveis renomeadas precisam ser atualizadas.
- Documentos que citam caminhos de código (`CLAUDE.md`, `README.md`, `docs/*.md`).
- Mudanças seguintes (`add-document-ingestion` em diante) já nascem em inglês.
