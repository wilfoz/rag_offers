# Proposal

## Why

Hoje o formulário "Registrar pasta de propostas" pede o caminho da pasta no servidor digitado à mão (por exemplo `/data/proposals/BRA-2026`). O orçamentista não conhece o caminho dentro do contêiner, erra a digitação e só descobre ao enviar. Navegar pelas pastas disponíveis é mais simples e evita caminho inexistente.

O seletor de pasta do navegador não resolve: ele dá acesso aos arquivos, mas não ao caminho no servidor, e quem lê a pasta é a API, dentro do Docker, pela pasta de propostas montada somente leitura.

## What Changes

- Navegador de pastas no formulário "Registrar pasta de propostas", no lugar do campo de caminho: começa na pasta de propostas montada no servidor, mostra as subpastas, permite entrar e voltar (trilha de navegação) e registrar a pasta atual.
- Rota da API que lista as subpastas de uma pasta dentro da raiz de navegação, sem sair dela.
- Pastas já registradas aparecem marcadas.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `opportunity-inventory`: o registro da pasta raiz passa a ser feito navegando pelas pastas do servidor.

## Impact

- Backend: nova rota de listagem de pastas no módulo de inventário; configuração da raiz de navegação (`PROPOSALS_DIR`, padrão `/data/proposals`).
- Frontend: diálogo "Registrar pasta de propostas" da lista de oportunidades.
- Nenhuma escrita nas pastas: a listagem só lê nomes de pastas.
