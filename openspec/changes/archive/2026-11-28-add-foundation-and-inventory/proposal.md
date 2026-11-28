# Proposal

## Why

Hoje não existe ambiente nem base de dados: cada análise recomeça da leitura das pastas. O workflow (passos 1 a 3) exige registrar a pasta raiz, inventariar as oportunidades e saber o que já foi analisado antes de qualquer outra capacidade.

## What Changes

- Ambiente de desenvolvimento em Docker, com banco de dados persistente.
- Registro de pastas raiz de propostas e inventário das oportunidades e de seus arquivos.
- Detecção de arquivos novos, alterados e removidos, para análise incremental.
- Registro do arquivo vigente de estudo de custo, por indicação do orçamentista.
- Arquivos DWG entram apenas no inventário.
- Estrutura da aplicação web conforme o protótipo (`Prototipagem/`): navegação, sistema de design Broadsheet e painel de origem.

## Capabilities

### New Capabilities

- `opportunity-inventory`: Inventário de pastas, oportunidades e arquivos, com situação de análise e arquivo vigente.
- `app-shell`: Estrutura comum da aplicação web: navegação, sistema de design e painel de origem.

### Modified Capabilities

Nenhuma.

## Impact

- Novo ambiente Docker: banco PostgreSQL, API NestJS, processo trabalhador e frontend Angular.
- Leitura somente de leitura das pastas de propostas (Google Drive) e da pasta de templates.
- Base para todas as demais mudanças.
