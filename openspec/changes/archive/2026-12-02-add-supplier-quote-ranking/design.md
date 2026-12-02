# Design

## Context

As pastas `3 - Cotações/3.2 - Recebido` das pilotos estão vazias. As cotações reais estão em `004-2026/8 - Cotações e Contratos` (copiada para a cópia local em 01/12/2026, somente leitura no G:):

- `Proposta/Recebido/<categoria>/<fornecedor>/…`: serviços por categoria (Sondagem, Engenharia, Topografia e Aerolevantamento, Estrutura, Fundações Especiais, Fundação Rio Paraná, Estudo de Navegação), em PDF, com propostas técnicas e comerciais separadas e revisões (`Rev01`, `_R01`, `_REV01`);
- `Fornecimentos/LOTE 4/<fornecedor>/<data R n>/…`: fornecimento de materiais (cabos, ferragens);
- `Proposta/Equalização de propostas 004-2026.xlsx`: a equalização feita pela equipe, usada na conferência (tarefa 4.1).

Decisões do orçamentista (01/12/2026): usar essas amostras e comparar materiais e serviços. Nas oportunidades comuns, a mesma lógica vale para `3 - Cotações/3.2 - Recebido/<categoria ou fornecedor>/…`.

O texto dos PDFs já é extraído pela análise de documentos (`document_chunk`, com página e localizador); a cotação é lida desse texto, sem abrir o arquivo de novo.

## Goals / Non-Goals

**Goals:** localizar as cotações recebidas e a revisão vigente de cada fornecedor; extrair cabeçalho, itens, impostos e frete, com a página de cada item; conferir a soma dos itens com o total; associar itens equivalentes entre fornecedores da mesma categoria, com unidade comum e confirmação das associações incertas; ranking por item e total por fornecedor, na base declarada; avisos; tela Cotações.

**Non-Goals:** escolher fornecedor; alterar a planilha de custo; cotações em planilha ou e-mail (só PDF e o texto já extraído de DOC/DOCX); estimar imposto ou frete que a cotação não informa.

## Decisions

### Cotações recebidas

Arquivo de cotação: da seção cujo nome tem "Cotações", abaixo de uma pasta `Recebido`/`Recebidos` ou `Fornecimentos`, nunca de `Enviado` nem de `Contratos`. Categoria: a primeira pasta abaixo de `Recebido` (ou "Fornecimentos"); fornecedor: a pasta seguinte (no fornecimento, a pasta abaixo do lote). Lote: o número de "Lote N" nas pastas ou no nome, comparado com o número do escopo ("Lote 4" ↔ "Lote 04"); sem lote identificado, a cotação aparece em todos os escopos com essa observação.

Revisão vigente: arquivos do mesmo fornecedor com o mesmo nome-base (sem `Rev01`, `R1`, `_REV01`, ` (1)`) formam uma família; vale a de maior revisão e, no empate, a mais recente; as demais ficam como superadas. Arquivo duplicado (mesmo hash) é ignorado.

### Extração

Tarefa `extract_quote` da camada de modelos (Anthropic `claude-opus-5-5`, esforço `medium`), na fila, uma por documento: recebe o texto da cotação com a marcação de página e devolve fornecedor, número, data, validade (data ou prazo em dias), moeda, impostos (`included`, `not_included` ou `not_informed`, com o texto e as alíquotas citadas), frete (`included`, `not_included` ou `not_informed`, com valor quando houver), condição de pagamento, total informado e os itens (descrição, unidade, quantidade, preço unitário, preço total e página). Documento sem preço (proposta técnica) fica como `no_prices`. Os valores numéricos têm de aparecer no texto da página citada (conferência por texto, como nas citações das respostas); item sem essa confirmação é descartado e contado.

Conferência da soma: soma dos totais dos itens comparada com o total informado; diferença acima de 0,5% fica como aviso "soma dos itens difere do total".

### Normalização

Por categoria, tarefa `normalize_quote_items`: recebe os itens das cotações vigentes e devolve itens de comparação (nome, unidade de comparação) e, para cada item cotado, o item de comparação e a confiança (`high` ou `low`). A conversão de unidade é feita no domínio, por tabela fixa (t ↔ kg, km ↔ m, mil ↔ unidade, vb/gl/serviço como unidade única); unidade sem conversão conhecida deixa a associação incerta. Associações `low` ou com unidade sem conversão vão para a fila "Associações para confirmar" (Confirmar / Não é o mesmo); só as confirmadas ou de confiança alta entram no ranking.

### Base de comparação e ranking

Por item: preço unitário na unidade de comparação, com impostos quando a cotação os inclui ou informa a alíquota (o imposto é somado e a alíquota citada); impostos não informados deixam o preço como está, com o aviso. O frete entra no total por fornecedor quando a cotação informa o valor; frete não incluído ou não informado é observação na linha e no total. A tela sempre declara a base ("preço + impostos informados; frete no total").

Ranking por item: fornecedores em ordem crescente na base, com preço, impostos, frete e observações; quem não cotou aparece como "Não cotado". Total por fornecedor: soma dos itens cotados na categoria, frete informado, validade e avisos (total parcial, validade vencida, soma diferente do total, condição diferente).

Validade: vencida quando a data de validade (ou a data da cotação mais o prazo) é anterior à data da consulta.

### Dados, rotas e tela

Tabelas `quote` (arquivo, documento, categoria, fornecedor, lote, família, vigente, situação da extração, cabeçalho, avisos), `quote_item` (posição, descrição, unidade, quantidade, preços, página, trecho), `quote_compare_item` (oportunidade, categoria, nome, unidade) e `quote_item_match` (item cotado, item de comparação, fator de conversão, confiança, situação). Rotas: `GET /opportunities/:id/quotes?scope=` (categorias, cotações, associações para confirmar, ranking e totais), `POST /opportunities/:id/quotes/extract` (enfileira a extração das cotações vigentes não extraídas), `POST /opportunities/:id/quotes/normalize` (`{category}`), `PUT /quote-matches/:id` (confirmar ou recusar). A página Cotações do protótipo passa a estar disponível; cada linha do ranking abre no painel de origem o arquivo e a página do item.

## Risks / Trade-offs

- PDF digitalizado sem texto → o documento aparece como "sem texto extraído" e fica fora da comparação.
- Propostas de serviço com preço global único → o item de comparação é o serviço da categoria; a comparação fica entre totais.
- Lote citado só no corpo da proposta → sem lote identificado; a observação aparece na tela.
- Custo de modelo: uma chamada por cotação vigente e uma por categoria; a extração só roda quando pedida.
