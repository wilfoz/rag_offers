# Design

## Execução

- **API e trabalhador:** rodam a partir da raiz do repositório com `node --env-file=.env backend/dist/<main|worker>.js` (Node 24, sem dependência nova). Caminhos relativos do `.env` (`./templates`, `./data/saida`) são resolvidos a partir da raiz. As migrações continuam na partida, com o bloqueio já existente.
- **Banco e tela:** continuam no Compose. O nginx da tela troca `http://api:3000` por `${API_UPSTREAM}` (padrão `http://host.docker.internal:3000`), pelo mecanismo de templates da imagem oficial do nginx (`/etc/nginx/templates/*.template` com `envsubst`).
- **Endereço de escuta:** a API escuta em `API_HOST` (padrão `0.0.0.0`). Com `127.0.0.1` o nginx do Docker Desktop não alcança a API pelo `host.docker.internal`.
- **Perfil `docker`:** `api` e `worker` ficam no perfil `docker` do Compose, para quem não precisa do G:. Eles não fazem parte do `docker compose up` padrão.
- **OCR:** precisa de Poppler e Tesseract no PATH do Windows. Sem eles, o OCR já fica indisponível e as páginas digitalizadas seguem sem texto.

## Locais e caminhos

- **Locais:**
  - `BROWSE_ROOTS` (caminhos separados por `;`) define os locais;
  - sem ele, os locais são as unidades encontradas testando `A:\` a `Z:\`;
  - o local é o ponto de partida, e a navegação nunca sai dele.
- **Caminho pedido:**
  - a API recebe o caminho absoluto;
  - recusa `..`, `.` e caminho fora dos locais;
  - confere o caminho real (`realpath`) dentro do local.
- **Comparação de pastas:**
  - no Windows ignora a caixa (o `realpath` do G: não corrige a caixa), a barra no fim e o separador;
  - raiz de unidade (`G:\`) é tratada como pasta que contém todo o resto da unidade;
  - a mesma função vale para a sobreposição de pastas raiz e para as checagens de "arquivo dentro da pasta raiz", que hoje usam `startsWith(root + sep)` e falham com raiz de unidade e com caixa diferente.

## Atalhos do Google Drive

No Drive para desktop, um atalho de pasta é um arquivo `X.lnk` que não pode ser lido (é de nuvem). O destino é a pasta `<unidade>\.shortcut-targets-by-id\<id>\X`. A listagem de uma pasta da unidade casa cada `X.lnk` com as pastas `X` em `.shortcut-targets-by-id` da mesma unidade:

- com um destino, aparece "X" como pasta, marcada "Atalho do Drive", e abrir leva ao destino;
- com dois destinos de mesmo nome, aparecem os dois, cada um com o identificador;
- sem destino, o atalho não aparece (é atalho de arquivo, ou o destino não está sincronizado).

`.shortcut-targets-by-id` continua oculta, como as demais pastas que começam com ponto.

## Só leitura

No Docker a montagem `:ro` garantia que nada escrevia nas pastas de propostas. No Windows a garantia é do código: os únicos que escrevem são o armazenamento de saída (`OUTPUT_DIR`, que já recusa sobrescrever) e a pasta temporária do OCR. O registro recusa pasta raiz que contenha `OUTPUT_DIR` ou `TEMPLATES_DIR`.

A marca "Montada com escrita" saiu da tela porque, no Windows, a permissão de escrita do usuário não indica risco.

## Riscos

- O primeiro acesso a arquivos do Drive faz o download sob demanda, o que deixa mais lentos o hash dos arquivos com data diferente e a análise.
- O firewall do Windows pergunta sobre a porta da API; basta permitir redes privadas.
