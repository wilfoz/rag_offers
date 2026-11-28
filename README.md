# RAG-OFERTAS

Agente de apoio a ofertas e orçamentos de construção de linhas de transmissão. O código é escrito mudança a mudança, seguindo as especificações OpenSpec. Implementada até agora: `add-foundation-and-inventory` (ambiente, inventário das pastas, planilha vigente e estrutura da aplicação web).

## Estrutura

```
CLAUDE.md                     instruções e regras para o agente
docker-compose.yml            banco (PostgreSQL + pgvector), API, trabalhador e frontend
.env.example                  variáveis de ambiente (copiar para .env)
backend/                      API NestJS e processo trabalhador (fila no PostgreSQL), migrações SQL
frontend/                     aplicação Angular com o sistema de design Broadsheet
packages/planilhas/           leitor e extrator de planilhas copiados do lt-ofertas-dashboard (ver ORIGEM.md)
data/                         cópia local das propostas e arquivos gerados (fora do git)
docs/                         levantamento, mapeamentos, protótipo das telas, roteiro, licenças
Prototipagem/                 protótipo das telas e sistema de design Broadsheet
templates/                    templates de proposta e Controle de Ofertas
openspec/                     especificações vigentes (specs/) e mudanças (changes/)
.claude/skills/               skills oficiais (Anthropic e OpenSpec); origem em FONTES.md
```

## Como rodar

Requisitos: Docker Desktop e, para desenvolvimento e testes fora do Docker, Node.js 22.20 ou superior.

1. `copy .env.example .env` e trocar a senha do banco.
2. Pastas de propostas: o Docker Desktop não enxerga a unidade `G:` do Google Drive. Copiar as oportunidades para `data/propostas/BRA-2026` (por exemplo com `robocopy <origem> <destino> /E /COPY:DAT /DCOPY:T`, que só lê a origem) ou apontar `PASTA_PROPOSTAS_HOST` para outra pasta local. A pasta é montada como somente leitura.
3. `docker compose up -d --build`
4. Abrir http://localhost:8080, usar **Registrar pasta** com `/dados/propostas/BRA-2026` e aguardar o inventário.
5. Na oportunidade, abrir **Planilha vigente**, indicar a versão e usar **Confirmar e extrair**. A conferência da extração aparece na mesma tela.
6. Carga inicial do `BASE/base.json`, uma única vez: ver `docs/extracao-planilha-custo.md`, seção 4.

Rotas principais da API (em http://localhost:3000/api ou pelo frontend em /api): `POST /pastas`, `POST /pastas/:id/inventarios`, `GET /oportunidades`, `GET /oportunidades/:id/estudo-custo`, `PUT /oportunidades/:id/estudo-custo/vigente`, `GET|POST /oportunidades/:id/extracao`, `POST /controle/importacoes` (sem corpo, importa o Controle de Ofertas mais recente de `templates/`), `GET /oportunidades/:id/controle`, `GET /controle/sem-oportunidade`, `GET /arquivos/:id/conteudo`.

## Desenvolvimento

```
npm install                    dependências de todos os pacotes (workspaces)
npm run typecheck              verificação de tipos
npm test                       testes do pacote de planilhas, do backend e do frontend
                               (os de planilha-piloto leem data/propostas/BRA-2026 ou LT_PROPOSTAS; sem elas, são pulados)
npm run spec:validate          openspec validate --all
```

Os testes do backend que usam banco precisam de `TEST_DATABASE_URL` apontando para um banco com "teste" no nome (por exemplo `postgres://rag:<senha>@localhost:5433/rag_teste`, com o contêiner `db` no ar); sem a variável, são pulados com aviso. O banco de teste é apagado a cada execução.

`frontend/src/styles/broadsheet.css` é cópia da folha do protótipo, gerada por `node frontend/tools/broadsheet.mjs --copiar`; o build confere a cópia.

## Mudanças

Ver `docs/roteiro-de-mudancas.md`: 8 mudanças, na ordem de implementação. Para implementar a próxima, `/opsx:apply <mudança>`.
