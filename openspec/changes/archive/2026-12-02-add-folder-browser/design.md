# Design

## Context

A API roda no Docker e lê as propostas pela pasta montada somente leitura (`${PROPOSALS_HOST_DIR}` → `/data/proposals`). O registro (`POST /root-folders`) recebe um caminho absoluto e o valida (`FolderProbe.refusalReason`). O navegador não tem como entregar um caminho do servidor, então a navegação é servida pela própria API.

## Goals / Non-Goals

**Goals:** navegar pelas subpastas a partir da pasta de propostas montada; registrar a pasta atual; marcar as já registradas; nunca sair da raiz de navegação.

**Non-Goals:** listar arquivos; criar, renomear ou apagar pastas; navegar por outras pastas do servidor; seletor de pasta do sistema operacional.

## Decisions

### Raiz de navegação

`PROPOSALS_DIR` (configuração, padrão `/data/proposals`). A rota recebe um caminho relativo a essa raiz; o caminho é resolvido e recusado quando sai dela (`..`, caminho absoluto, link simbólico que aponta para fora). O registro continua recebendo o caminho absoluto resultante e passando pela validação atual.

### Listagem

`GET /folders?path=<relativo>` devolve a pasta atual (caminho relativo, caminho absoluto, trilha) e as subpastas em ordem alfabética, cada uma com o nome, o caminho relativo e se já é pasta raiz registrada. Só pastas: arquivos e pastas ocultas (começadas por `.`) ou de sistema (`$RECYCLE.BIN`, `System Volume Information`) ficam de fora. Leitura com `readdir` e `withFileTypes`; nenhuma escrita.

### Tela

O diálogo "Registrar pasta de propostas" troca o campo de caminho pelo navegador: trilha de navegação (raiz › pasta › subpasta) com cada nível clicável, lista das subpastas (clicar entra na pasta; marca "registrada" nas já registradas), o caminho absoluto da pasta atual como informação e o botão "Registrar esta pasta e inventariar". Estados de carregamento, pasta vazia e erro (sem permissão, pasta removida).

## Risks / Trade-offs

- Pasta de propostas com muitas subpastas → a lista é só de nomes, sem contar arquivos; abre rápido.
- Pasta montada em outro lugar → a raiz vem de `PROPOSALS_DIR`, ajustável no `.env`.
