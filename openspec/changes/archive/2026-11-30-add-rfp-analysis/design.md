# Design

## Context

A ingestão (`add-document-ingestion`, arquivada em 30/11/2026) deixou os documentos do cliente classificados, com remessa, revisão, família, trechos com página ou seção e vetores; a camada de modelos faz saída estruturada validada e registra cada chamada; a extração da planilha de custo guarda atividades, cronograma, indicadores e dados técnicos com a célula de origem. Nas oportunidades-piloto, a ENGIE tem 348 documentos do cliente vigentes em três remessas (25/03, 06/04 e 05/05/2026) e o Lote 02 (Axia) tem três remessas (25/08, 27/08 e 14/10/2026).

Decisões do orçamentista (30/11/2026):
- O atendimento é **sugerido pelo modelo e confirmado pelo orçamentista**.
- Entram por padrão os **principais tipos** de documento, e o orçamentista acrescenta ou retira antes de gerar.
- A coluna "Efeito" da comparação é **texto sugerido pelo modelo**; a ligação com os campos da Proposta Comercial e da ficha 06.06B fica para `add-proposal-assembly`.

## Goals / Non-Goals

**Goals:** matriz de exigências e riscos com fonte e trecho conferidos; atendimento sugerido com a célula da planilha e confirmado à mão; lista de questionamentos e exportação; comparação entre remessas com trechos antes e depois; tela do protótipo complementar.

**Non-Goals:** preencher a Proposta Comercial e as fichas (montagem da proposta); mitigação dos riscos (preenchida pela equipe na montagem); análise de desenhos e traçados.

## Decisions

### Módulo

`backend/src/modules/rfp-analysis`, em camadas. Depende das portas da camada de modelos e lê, pelo seu próprio repositório, as tabelas de documentos, trechos e extração (somente leitura). O escopo é a oportunidade e, nos estudos de leilão, o lote (`document.lot`, que é o mesmo texto do escopo da planilha de custo).

### Seleção padrão dos documentos

Documentos do cliente, vigentes, sem duplicados, com texto, cujo nome ou pastas (abaixo da seção) indicam: RFP/RFQ, termo de referência, especificação técnica (como palavra, não dentro de códigos como `ABLT-GELT-ET-M-ESDE`), edital, minuta ou anexo de contrato, matriz de riscos ou de responsabilidades, multas, seguros, marcos contratuais, garantias, diretrizes e requisitos, saúde e segurança. Desenhos, traçados e planilhas de preços ficam fora do padrão. A regra roda sobre o caminho no momento da seleção, sem depender do subtipo gravado. A tela mostra páginas e trechos de cada documento, para o orçamentista avaliar o tamanho. Na mesma mudança, o subtipo `technical_specification` deixa de casar com `-ET-` no meio de códigos de desenho (regra da ingestão), e a pasta "ET" passa a valer como especificação técnica.

### Extração de exigências e riscos

Tarefa da fila `analyze_rfp`. Para cada documento selecionado, os trechos (sem a sobreposição) vão em lotes de até 40 mil caracteres, numerados, para a tarefa `extract_requirements` da camada de modelos (Anthropic `claude-opus-5-5`, esforço `medium`). O esquema devolve exigências `{passage, quote, text, category}` com `category` em `technical`, `commercial`, `contractual`, `hse`, e riscos `{passage, quote, text, responsible, limit}` com `responsible` em `contractor`, `client`, `shared`, `not_defined`. Cada item passa pela mesma conferência das citações da consulta: o trecho citado precisa estar no texto do trecho numerado; senão, o item é descartado e contado. A fonte do item é o documento e o local do trecho (página, seção ou aba e linhas). Exigências repetidas (mesmo texto normalizado no mesmo documento) viram uma.

### Atendimento

Depois da extração, a tarefa `assess_compliance` (esforço `medium`) recebe as exigências em lotes de 15. Para cada exigência vão os fatos da planilha de custo vigente mais próximos por palavras (atividades com quantidade e unidade, cronograma, dados técnicos e indicadores, cada um com um identificador e a aba e célula), até 25 por exigência, mais os fatos gerais (prazo total do cronograma e margem bruta). O esquema devolve `{requirement, status, justification, facts[]}` com `status` em `complies`, `deviation`, `to_clarify`; identificadores de fatos inexistentes são descartados. Sem planilha vigente extraída, nenhum fato vai e as exigências ficam `to_clarify` com o motivo "sem planilha de custo vigente extraída", sem chamar o modelo.

O atendimento gravado tem origem `suggested` até o orçamentista confirmar (`PUT /rfp-requirements/:id/compliance`), quando passa a `confirmed`, com data e observação; a sugestão original fica guardada. Ao gerar de novo, as confirmações da análise anterior são herdadas pelas exigências de mesmo texto normalizado e mesmo documento.

### Questionamentos e exportação

A lista de questionamentos são as exigências `to_clarify` (sugeridas ou confirmadas). A exportação (`POST /rfp-analyses/:id/export`) grava, com `buildXLSX` do pacote de planilhas, um `.xlsx` novo na pasta de destino (`OUTPUT_DIR`, montada em `/data/output`), com as abas Exigências, Riscos e Questionamentos e as colunas de fonte (arquivo, local, revisão, trecho) e de atendimento (situação, origem, justificativa, células da planilha). O nome leva a oportunidade e a data; se existir, recebe sufixo `-2`, `-3`.

### Comparação entre remessas

Remessas são as datas de remessa dos documentos do cliente no escopo. A comparação de A para B é cumulativa: o estado em A é, por família, o documento mais recente com remessa até A; o estado em B, até B.
- **Novos:** famílias que aparecem só no estado B.
- **Alterados:** famílias cujo documento de B é outro e tem conteúdo diferente (hash) do de A.
- **Removidos:** documentos do estado A cujo arquivo saiu do inventário. Como as remessas são pastas acumulativas, a ausência numa remessa não significa remoção.

Para os alterados, o texto dos dois documentos é remontado a partir dos trechos (descontando a sobreposição), dividido em frases por local, e comparado pelo algoritmo de Myers; frases alteradas vizinhas formam um trecho alterado com o texto antes, o texto depois e o local no documento novo. O limite é de 200 trechos alterados por documento, com aviso.

O efeito é pedido pelo orçamentista (`POST .../delivery-comparison/effects`, tarefa da fila `suggest_change_effects`): a tarefa `describe_change_effect` (esforço `low`) recebe os trechos alterados em lotes de 20 e devolve uma frase por trecho. O efeito fica guardado por par de documentos e trecho (`rfp_change_effect`) e aparece sempre como sugestão.

### Tabelas

`rfp_analysis` (oportunidade, escopo, documentos selecionados, extração de custo usada, situação, tarefa, contagens, erro), `rfp_requirement` (categoria, texto, documento, trecho, local, citação, atendimento, origem, sugestão original, justificativa, fatos da planilha, confirmação, observação), `rfp_risk` (texto, responsável, limite, documento, trecho, local, citação) e `rfp_change_effect`.

### Rotas

`GET /opportunities/:id/rfp-analysis/documents?scope=`, `POST /opportunities/:id/rfp-analysis` (`{scope, documentIds}`), `GET /opportunities/:id/rfp-analysis?scope=`, `PUT /rfp-requirements/:id/compliance`, `POST /rfp-analyses/:id/export`, `GET /opportunities/:id/deliveries?scope=`, `GET /opportunities/:id/delivery-comparison?scope=&from=&to=`, `POST /opportunities/:id/delivery-comparison/effects`.

### Tela

Rota `/opportunities/:id/rfp`, ligada pela visão geral da oportunidade. Três abas, como no protótipo: Exigências (filtros por categoria e atendimento, atendimento com selo "sugerido" e escolha para confirmar, fonte no painel de origem, lista de questionamentos e exportação), Riscos e Remessas (escolha de A e B, novos, removidos, alterados e trechos antes e depois, com o efeito sugerido). Antes da primeira geração, e por um botão depois, a seleção dos documentos com caixas de marcar.

## Risks / Trade-offs

- Custo por geração (a seleção padrão da ENGIE dá cerca de 1.500 trechos, uns 400 mil tokens de entrada) → seleção com tamanho visível, chamadas registradas por análise, geração só a pedido.
- O modelo pode deixar exigências de fora → a matriz mostra os documentos lidos e o orçamentista pode acrescentar documentos e gerar de novo; a conferência das citações evita itens inventados, não omissões.
- Sugestão de atendimento errada → nunca vale como decisão: fica como sugestão até a confirmação, com a célula usada à vista.
- Comparação por frases sofre com quebras de linha diferentes entre versões → normalização de espaços e hifenização antes de comparar.

## Ajustes da verificação com as oportunidades-piloto (30/11/2026)

- **Seleção padrão sem o subtipo gravado.** Documentos como `RFP_AB - LT Trecho C e D_Final.pdf` e os capítulos de "Diretrizes e Requisitos" ficavam fora porque a ingestão os tinha gravado como desenho ou traçado (regras antigas). A seleção decide só pelo nome e pelas pastas; traçados saem pela extensão (KMZ, KML). Na ingestão, `-ET-` dentro de códigos de desenho deixou de ser especificação técnica, "diretrizes" deixou de ser traçado e a pasta "ET" passou a valer como especificação.
- **Cláusulas nos DOCX.** Minutas sem estilos de título ficavam com a fonte "início do documento". A leitura do DOCX abre uma seção a cada cláusula numerada até o segundo nível ("CLÁUSULA 3", "3.1"); subcláusulas mais fundas ficam dentro da seção, e as linhas do sumário não abrem seção. No Lote 02, 196 das 336 exigências passaram a citar a cláusula.
- **Limite do risco.** Limite não informado não é "sem limite": o risco só aparece como "sem limite" quando o documento diz isso; o resto mostra "Não informado".
- **Critérios do atendimento.** Na primeira geração, 347 de 350 exigências ficaram "A esclarecer", porque o modelo usou o estado para "não dá para conferir na planilha". Os critérios passaram a ser: "Atende" quando a planilha considera a exigência ou quando é uma obrigação sem custo próprio e nada a contradiz; "A esclarecer" quando é ambígua, depende do cliente ou tem custo, quantidade ou prazo próprios que a planilha não mostra. No Lote 02: 197 "Atende", 139 "A esclarecer", nenhum "Desvio". A margem bruta saiu dos fatos gerais.
- **Custo medido.** Cada geração do Lote 02 (8 documentos, 326 trechos) usou cerca de 345 mil tokens de entrada e 97 mil de saída. A geração da ENGIE com a seleção padrão (22 documentos) levou 56 minutos e usou 1,66 milhão de tokens de entrada e 411 mil de saída (45 chamadas de extração e 102 de atendimento): o atendimento, com até 25 fatos por exigência, consome dois terços da entrada. Deu 1.524 exigências (958 de SMS, 925 delas das Diretrizes de Saúde e Segurança), 807 "Atende", 712 "A esclarecer", 5 "Desvio", 183 riscos, nenhum "sem limite", e 1 item descartado pela conferência da citação. A estimativa de 400 mil tokens de entrada (riscos) fica corrigida para esta ordem de grandeza.
