# RAG-OFERTAS

Agente de apoio a ofertas e orçamentos de construção de linhas de transmissão. O código é escrito mudança a mudança, seguindo as especificações OpenSpec. Implementada até agora: `add-foundation-and-inventory` (ambiente, inventário das pastas, planilha vigente e estrutura da aplicação web).

## Estrutura

```
CLAUDE.md                     instruções e regras para o agente
docker-compose.yml            banco (PostgreSQL + pgvector) e frontend; API e trabalhador no perfil "docker"
.env.example                  variáveis de ambiente (copiar para .env)
backend/                      API NestJS e processo trabalhador (fila no PostgreSQL), em camadas por módulo; migrações SQL
frontend/                     aplicação Angular com o sistema de design Broadsheet
packages/spreadsheets/        leitor de planilhas (src/lib copiado do lt-ofertas-dashboard, ver ORIGEM.md) e extração pelo mapa
data/                         arquivos gerados e valores de controle das pilotos (fora do git)
docs/                         levantamento, mapeamentos, protótipo das telas, roteiro, licenças
Prototipagem/                 protótipo das telas e sistema de design Broadsheet
templates/                    templates de proposta, Controle de Ofertas e planilhas-modelo (templates/planilhas/, XLSX ou XLSM em branco)
openspec/                     especificações vigentes (specs/) e mudanças (changes/)
.claude/skills/               skills oficiais (Anthropic e OpenSpec); origem em FONTES.md
```

## Como rodar

Requisitos: Docker Desktop e Node.js 22.20 ou superior no Windows. O Docker Desktop não lê a unidade `G:` do Google Drive, onde ficam as propostas; por isso a API e o trabalhador rodam no Windows, e o banco e a tela no Docker.

1. `copy .env.example .env`, trocar a senha do banco e conferir `DATABASE_URL` (mesma senha e porta).
2. Banco e tela: `docker compose up -d --build`.
3. API e trabalhador, em dois terminais na raiz: `npm install` e `npm run build:backend` (uma vez e a cada mudança no backend); depois `npm run api` e `npm run worker`. No primeiro uso o firewall do Windows pergunta sobre o Node: permitir só redes privadas. O reconhecimento de texto (OCR) das páginas digitalizadas precisa do Poppler e do Tesseract no PATH; sem eles, essas páginas ficam sem texto.
4. Abrir http://localhost:8080, em **Oportunidades** usar **Pastas de propostas** e **Adicionar pasta**, navegar a partir de "Este computador" até a pasta das propostas (por exemplo `G:\Meu Drive` e o atalho `BRA-2026`) e registrar. As pastas são só lidas, nunca alteradas.

Sem o `G:`, o perfil `docker` (`docker compose --profile docker up -d --build`, com `API_UPSTREAM=http://api:3000` no `.env`) roda tudo no Docker, navegando só pela pasta montada de `PROPOSALS_HOST_DIR` (padrão `./data/propostas`, só leitura).
5. Na oportunidade, abrir **Planilha vigente**, indicar a versão e usar **Confirmar e extrair**. A conferência da extração aparece na mesma tela.
6. Carga inicial do `BASE/base.json`, uma única vez: ver `docs/extracao-planilha-custo.md`, seção 4.

Rotas principais da API (em http://localhost:3000/api ou pelo frontend em /api): `GET|POST /root-folders`, `POST /root-folders/:id/inventories`, `GET /opportunities`, `GET /opportunities/:id/cost-study`, `PUT /opportunities/:id/cost-study/selection`, `GET|POST /opportunities/:id/proposal-documents` (documentos anexados à proposta, os únicos analisados), `DELETE /opportunities/:id/proposal-documents/:fileId`, `GET /opportunities/:id/proposal-workbook`, `PUT|DELETE /opportunities/:id/cost-template`, `GET /cost-templates`, `GET|POST /opportunities/:id/extraction`, `POST /offer-control/imports` (sem corpo, importa o Controle de Ofertas mais recente de `templates/`), `GET /opportunities/:id/offer-control`, `GET /offer-control/unmatched`, `GET /files/:id/content`, `GET /opportunities/:id/documents`, `POST /knowledge/queries`, `GET /knowledge/filters`, `GET /model-gateway/tasks`, `GET /model-calls`, `POST /embedding-index/reindex`, `GET /tasks/:id`, `GET /health`.

## Desenvolvimento

```
npm install                    dependências de todos os pacotes (workspaces)
npm run typecheck              verificação de tipos
npm test                       testes do pacote de planilhas, do backend e do frontend
                               (os de planilha-piloto leem PILOT_PROPOSALS_DIR ou data/propostas/BRA-2026; sem elas, são pulados)
npm run spec:validate          openspec validate --all
```

Os testes do backend que usam banco precisam de `TEST_DATABASE_URL` apontando para um banco com "teste" no nome (por exemplo `postgres://rag:<senha>@localhost:5433/rag_teste`, com o contêiner `db` no ar); sem a variável, são pulados com aviso. O banco de teste é apagado a cada execução.

`frontend/src/styles/broadsheet.css` é cópia da folha do protótipo, gerada por `node frontend/tools/broadsheet.mjs --copiar`; o build confere a cópia.

## Mudanças

Ver `docs/roteiro-de-mudancas.md`: 8 mudanças, na ordem de implementação. Para implementar a próxima, `/opsx:apply <mudança>`.
