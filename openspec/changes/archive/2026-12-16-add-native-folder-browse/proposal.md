# Proposal

## Why

Em 02/12/2026 o orçamentista esclareceu que a cópia `data/propostas` era só para teste: o usuário deve navegar até a pasta onde as propostas estão de fato e registrá-la, e o sistema inventaria, analisa e guarda no banco a partir dela. As propostas ficam no Google Drive para desktop (`G:\.shortcut-targets-by-id\…\BRA-2026`).

O Docker Desktop não lê o G:: no mesmo dia, a `BRA-2026` do G: montada num contêiner apareceu com 0 itens, enquanto no Windows tem 40 pastas. A API e o trabalhador, que leem as pastas, precisam rodar no Windows. A suíte do backend já roda nativamente no Windows contra o PostgreSQL do Docker.

Esta mudança substitui a pasta-mãe e a tradução de caminhos do contêiner, que eram o desenho anterior desta mesma mudança (`add-parent-browse-location`, não arquivada).

## What Changes

- **API e trabalhador no Windows:** rodam com o Node do Windows (`npm run api` e `npm run worker`, lendo o `.env`). O banco e a tela continuam no Docker; o nginx da tela encaminha `/api` para a API no Windows. Os serviços `api` e `worker` do Compose ficam num perfil à parte.
- **Navegação a partir de "Este computador":** o formulário abre na lista das unidades do computador (ou dos locais de `BROWSE_ROOTS`, quando definido) e navega por caminhos reais. A trilha e o campo "Pasta a registrar" mostram o caminho do Windows.
- **Atalhos de pasta do Google Drive:** em pastas do Drive, os atalhos (`BRA-2026.lnk`) aparecem como pastas e abrem o destino em `.shortcut-targets-by-id`.
- **Caminhos no Windows:** comparação de pastas sem diferença de caixa, raiz de unidade tratada, e as checagens de "arquivo dentro da pasta raiz" usam a mesma regra.
- **Pastas do sistema protegidas:** o registro recusa pasta que contenha a pasta de destino (`OUTPUT_DIR`) ou a de templates (`TEMPLATES_DIR`).
- **Fim da cópia local:** sai o texto "copie-a para…" e a marca "Montada com escrita"; "Atualizar lista" continua.
- **Configuração:** `OUTPUT_DIR` entra na configuração; saem `PROPOSALS_DIR`, `PROPOSALS_HOST_DIR`, `PROPOSALS_PARENT_DIR` e `PROPOSALS_PARENT_HOST_DIR`.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `opportunity-inventory`: o registro de pasta raiz navega pelas pastas reais do computador, a partir das unidades, e abre os atalhos do Google Drive.

## Impact

- **Execução:** `package.json` da raiz (scripts `build:backend`, `api` e `worker`), `docker-compose.yml` (perfil `docker`, sem `depends_on` da tela), nginx da tela com `API_UPSTREAM`, `.env.example`, README e CLAUDE.md (seção "Stack").
- **Backend:**
  - configuração (`outputDir`, `browseRoots`, `apiHost`);
  - domínio de navegação reescrito;
  - leitor de pastas (atalhos do Drive);
  - registro;
  - cinco checagens de caminho (download, análise, planilha do cliente, geometria e Controle de Ofertas).
- **Frontend:** vista "Adicionar pasta" do diálogo de pastas.
- **Dados:** as pastas registradas guardam caminhos do contêiner (`/data/proposals/BRA-2026`), que deixam de existir no Windows. Elas serão apontadas para o caminho real por "Trocar caminho" (`add-root-folder-management`).
