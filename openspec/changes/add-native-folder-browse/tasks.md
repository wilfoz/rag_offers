# Tasks

## 1. Execução no Windows

- [x] 1.1 Configuração: `outputDir`, `browseRoots` e `apiHost`, caminhos resolvidos a partir da raiz; os módulos usam `outputDir` em vez de `process.env.OUTPUT_DIR`; saem as variáveis da pasta montada e da pasta-mãe
- [x] 1.2 Scripts `build:backend`, `api` e `worker` na raiz, com `--env-file=.env`
- [x] 1.3 Compose: `api` e `worker` no perfil `docker`, tela sem `depends_on` da API; nginx com `API_UPSTREAM`
- [x] 1.4 `.env.example`, README e CLAUDE.md (seção "Stack")

## 2. Navegação

- [x] 2.1 Domínio: locais (unidades ou `BROWSE_ROOTS`), caminho absoluto dentro de um local, comparação sem caixa e com raiz de unidade, atalhos do Drive; com testes
- [x] 2.2 Listagem `GET /api/folders?path=` ("Este computador" sem caminho), leitor com atalhos do Drive
- [x] 2.3 Registro: barra final, sobreposição sem caixa, recusa de pasta que contém `OUTPUT_DIR` ou `TEMPLATES_DIR`
- [x] 2.4 Checagens de arquivo dentro da pasta raiz com a regra comum (download, análise, planilha do cliente, geometria, Controle de Ofertas)

## 3. Tela

- [x] 3.1 Vista "Adicionar pasta": "Este computador", trilha e campo com o caminho real, "Atalho do Drive", sem escolha de local nem texto de cópia; sai a marca "Montada com escrita"

## 4. Verificação

- [x] 4.1 Subir banco e tela no Docker e API e trabalhador no Windows; a tela carrega pela API no Windows
- [x] 4.2 Navegar até `G:\Meu Drive` e abrir o atalho `BRA-2026`, com o caminho real no campo
