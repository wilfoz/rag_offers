# Design

## Context

Os templates `templates/20XX-XXX-LT-CLIENTE-PROJETO-PT-R0.docx` e `…-PC-R0.docx` marcam os campos com sequências de "X" (carimbo, carta, número da proposta, introdução, escopo) e trazem valores de exemplo na tabela de características da linha (por exemplo "AAAC 650 Liga 1120") e na tabela de preços. A base já tem, com a fonte: a extração da planilha vigente (linhas, condutores, CG, cadeias, torres, histogramas `H{n}`, custo e venda de `RT` e `R{n}`), a indicação das planilhas com e sem REIDI (`cost_study_selection`), os campos da página do projeto preenchidos pelos documentos do cliente (data-base, prazo, garantias…), o Controle de Ofertas e o inventário com a seção "Proposta Entregue".

Decisões do orçamentista (01/12/2026):
- Os templates ganham uma **cópia com marcadores nomeados**; os originais não mudam.
- A planilha de preços e o cronograma no modelo do cliente são preenchidos por **sugestão do modelo, confirmada pelo orçamentista**; nenhum preço é estimado.
- As fichas FI.ELN.GEN-06.06 saem para `add-opportunity-forms`.

## Goals / Non-Goals

**Goals:** verificar se há proposta entregue; montar a minuta R0 da PT e da PC a partir das cópias marcadas, com cada campo preenchido registrado com a fonte e os demais como pendência; preencher uma cópia da planilha de preços e do cronograma do cliente com valores da planilha de custo confirmados; gerar o histograma de `H1` a `H5`; gravar na pasta de destino sem sobrescrever; gerar revisões com a lista de alterações; aprovar a revisão (a minuta nunca vira "entregue").

**Non-Goals:** fichas 06.06; enviar a proposta ao cliente; alterar a planilha de custo; textos jurídicos novos (as cláusulas do template ficam como estão).

## Decisions

### Templates com marcadores

`templates/marcadores/` guarda as cópias `20XX-XXX-LT-CLIENTE-PROJETO-PT-R0 (marcadores).docx` e `…-PC-R0 (marcadores).docx`, geradas por um comando (`npm run mark-templates -w backend`) a partir dos originais, por uma lista declarativa de substituições (texto do parágrafo ou da célula → marcador). Os marcadores seguem `{{chave}}` em inglês, como as demais chaves do sistema (`{{client}}`, `{{proposal_number}}`, `{{line_length}}`…); a equipe pode editar as cópias no Word. O preenchimento junta o texto dos trechos (runs) de cada parágrafo antes de procurar o marcador, porque o Word divide o texto em trechos; o valor herda a formatação do trecho onde o marcador começa.

A tabela de características da PT é uma por linha de transmissão: a tabela marcada é repetida para cada linha da planilha, com o nome da linha no título. Na tabela de preços da PC, a linha "LT" é repetida por linha de transmissão, mais a linha TOTAL.

### Mapa de campos

`backend/src/modules/proposal-assembly/domain/field-map.ts` declara cada marcador: rótulo, documento (PT, PC ou ambos) e como obter o valor, sempre com a fonte no formato do painel de origem:

| Marcadores | Fonte |
|---|---|
| `proposal_number`, `document_number`, `revision`, `issue_date`, `issue_date_long` | código da oportunidade (pasta), revisão gerada e data de emissão |
| `client`, `project`, `recipient` | Controle de Ofertas ou pasta (como na página do projeto) |
| `reference` | pendente: referência do RFP do cliente (preenchimento manual) |
| `lines_list`, `line_name` | `Datos` |
| `line_length`, `circuit_type`, `conductor`, `phases`, `cables_per_phase`, `bundle`, `shield_wire`, `opgw`, `insulator`, `suspension_strings`, `dead_end_strings`, `structures` | `R{n}`, `Condutores`, `CG`, `Cadenas`, `Torres` da planilha vigente |
| `price_with_reidi`, `price_without_reidi` (por linha e total) | `R{n}` e `RT` "TOTAL EPC", venda, da extração da planilha com REIDI e da sem REIDI |
| `price_base_date` | campo "data-base de preços" da página do projeto (documentos do cliente) |
| `elaborated_by` | pendente: iniciais de quem elaborou (preenchimento manual) |

Campo sem valor recebe o marcador de pendência `[PENDENTE: rótulo]`, destacado em amarelo; o valor de exemplo nunca fica. Depois de preencher, o documento é varrido: qualquer `{{…}}`, `[PENDENTE…]` ou sequência de três ou mais "X" restante entra na lista de pendências.

### Montagem

Tabela `proposal_draft` (oportunidade, escopo, revisão, situação `draft` ou `approved`, pasta de destino, arquivos gerados, campos preenchidos e pendentes com a fonte, arquivos complementares e lista de alterações). A montagem é síncrona (sem modelo de linguagem) e:

1. Recusa quando a oportunidade tem arquivos na seção "Proposta Entregue": a tela informa e aponta para a página e o dashboard.
2. Exige a planilha vigente extraída do escopo.
3. Monta PT e PC, gera o histograma (`.xlsx` com uma aba por linha `H{n}` e a do projeto `HT`, pessoas por fase e equipamentos por mês, em quantidade) e grava tudo na pasta de destino.

Nomes no padrão da empresa: `{código}-LT-{CLIENTE}-{Projeto}-PT-R{n}.docx` (espaços trocados por hífens), `…-PC-R{n}.docx`, `…-Histograma-R{n}.xlsx`.

### Pasta de destino

A pasta das propostas é montada somente leitura; os arquivos gerados vão para a pasta de saída (`OUTPUT_DIR`, montada em `/data/output`), numa subpasta escolhida pelo usuário (padrão: `{pasta da oportunidade}/R{n}`). A gravação usa criação exclusiva: se o arquivo existir, nada é gravado e a tela pede outro nome ou a revisão seguinte. "Abrir minuta" baixa o arquivo gerado.

### Planilha de preços e cronograma do cliente

Modelos candidatos: planilhas (`.xlsx`, `.xlsm`) dos documentos do cliente, vigentes, cujo nome ou pastas indicam planilha de preços, PPU, quadro de quantidades ou cronograma. O orçamentista escolhe o modelo de cada um (ou deixa pendente). A tarefa `suggest_price_mapping` da camada de modelos (Anthropic `claude-opus-5-5`, esforço `medium`) recebe as linhas do modelo (aba, linha, textos e células vazias candidatas) e os fatos da planilha de custo com identificador, valor, aba e célula (venda por grupo de `RT` e `R{n}`, atividades de `S{n}` com quantidade e venda, meses de início e fim de `CR{n}`), e devolve sugestões `{sheet, cell, fact, reason}`; fatos inexistentes ou células fora das linhas do modelo são descartados. O orçamentista confirma ou recusa cada sugestão; só as confirmadas são escritas numa cópia do modelo, célula a célula, sem mudar o resto do arquivo. O que ficou sem valor é listado como pendente. Sem modelo do cliente, o item fica pendente na página do projeto.

### Revisões

"Arquivos complementares": o orçamentista escolhe arquivos do inventário da oportunidade (por exemplo, uma nova remessa já analisada) e pode preencher de novo os campos da página pelos documentos. "Gerar revisão R{n+1}" monta de novo com a base atual e compara campo a campo com a revisão anterior: preenchidos, alterados (antes e depois, com a fonte) e pendências resolvidas. A revisão anterior não é tocada. "Aprovar revisão" marca a minuta como aprovada pelo orçamentista, com data; ela nunca é marcada como entregue (isso fica no Controle de Ofertas).

### Rotas e tela

`GET /opportunities/:id/assembly?scope=` (situação, proposta entregue, modelos candidatos, sugestões, revisões), `POST /opportunities/:id/assembly` (`{scope, folder}`: monta a próxima revisão), `POST /opportunities/:id/assembly/price-models` (`{scope, kind, documentId}`) e `POST …/price-models/:id/suggestions` (fila `suggest_price_mapping`), `PUT /price-suggestions/:id` (confirmar ou recusar), `POST /proposal-drafts/:id/approve`, `GET /proposal-drafts/:id/files/:name`. Tela `/opportunities/:id/assembly` conforme o protótipo complementar; na página do projeto, "Abrir minuta PT", "Abrir minuta PC" e "Aprovar revisão" passam a agir sobre a última revisão, e a situação mostra "campos do template: N de M com fonte".

A conferência com a proposta entregue (tarefa 5.1) usa um comando (`npm run assemble-proposal -w backend`) que monta numa pasta de conferência mesmo quando há proposta entregue, sem registro na base.

## Risks / Trade-offs

- A equipe editar a cópia marcada e quebrar um marcador → a varredura final lista o marcador ou o "XXX" restante como pendência; o comando de marcação pode ser rodado de novo a partir do original.
- Modelo do cliente com fórmulas e células mescladas → só células confirmadas são escritas, como valor; fórmulas do modelo não são alteradas e o Excel recalcula ao abrir.
- Sugestão errada de correspondência → nunca é gravada sem confirmação; cada sugestão mostra o fato (aba e célula) e o motivo.
- Planilha sem REIDI não extraída → a coluna sem REIDI fica pendente.
