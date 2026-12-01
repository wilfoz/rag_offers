# Design

## Context

As mudanças 1 a 5 deixaram, por oportunidade (e por lote nos estudos de leilão): o inventário com seção, remessa, revisão e situação de cada arquivo; a extração da planilha de custo vigente (linhas, R{n}, CR{n}, Torres, Condutores, CG, Cadenas, Suelos, Fundaciones, Travessias, Precip e a identificação da Info&Cond, cada valor com aba e célula); o Controle de Ofertas ligado à oportunidade (revisões, revisão vigente, resultado); os documentos do cliente com trechos, vetores e traçados KMZ resumidos (eixo, extensão, municípios dos atributos); e a análise do RFP.

Faltam: a matriz de condições da aba Info&Cond (linhas 49 em diante: para cada item de Ingeniería, Suministros, Construcción, Medioambiente e Servidumbres, o responsável `CLIENTE` ou `ELECNOR`, se o cliente aceita faturamento direto e o risco de câmbio), que a extração não lê; as coordenadas do eixo (o resumo do traçado só guarda contagens e extensões); e os campos que só existem nos documentos do cliente.

Decisões do orçamentista (30/11/2026):
- Campos que só estão nos documentos (condições comerciais e contratuais, topografia, data-base de preços…) são preenchidos **pelo modelo, com citação conferida**, a pedido, e guardados.
- Na engenharia, vale a **planilha vigente**; os documentos só preenchem o que a planilha não tem.
- O traçado do clima é **sugerido pelo sistema e confirmado pelo orçamentista**.

## Goals / Non-Goals

**Goals:** página do projeto com as sete seções do protótipo, cada valor ligado ao painel de origem, contagem de campos e pendentes por seção e lista de pendências; histórico de chuva e rajada do Open-Meteo guardado, com meses críticos, comentário cruzado com o cronograma e comparação com a aba `Precip`; leitura da matriz de condições da Info&Cond.

**Non-Goals:** campos do template preenchidos ("48 de 61"), minutas PT e PC e aprovação de revisão (`add-proposal-assembly`); link para o dashboard (`add-proposal-dashboard`); arquivos complementares enviados pelo usuário. Esses botões aparecem desabilitados, com a mudança que os entrega.

## Decisions

### Módulo

`backend/src/modules/project-page` (página e campos) e `backend/src/modules/climate` (histórico climático), em camadas. Ambos leem, por repositórios próprios e somente leitura, as tabelas de oportunidade, arquivos, documentos, trechos, extração e Controle de Ofertas. O escopo é a oportunidade e, nos estudos de leilão, o lote (o mesmo texto do escopo da planilha de custo e de `document.lot`).

### Matriz de condições da Info&Cond

O mapa da extração (`maps/calculo-lt.json`) ganha na aba Info&Cond uma tabela `conditions`, lida por rótulo: começa no rótulo `RESPONSABLE`, os grupos são os títulos em maiúsculas (INGENIERIA, SUMINISTROS, CONSTRUCCIÓN, MEDIOAMBIENTE, SERVIDUMBRES, IMPUESTOS) e cada item traz o responsável, o faturamento direto aceito e o risco de câmbio, com a célula. Os itens vão para `extraction_technical_datum` (grupo `conditions`). Precisa extrair de novo a planilha vigente das pilotos.

### Campos da página

Cada campo é `{key, section, label, value, status, source}`; `status` é `filled` ou `pending` com o motivo. A origem segue os tipos do painel (`workbook`, `document`, `calculated`, `api`).

| Seção | Campos e origem |
|---|---|
| Informações gerais | Cliente e empreendimento (pasta e Controle de Ofertas); tensão, extensão total e por trecho, circuitos (linhas e R{n}); estados (Datos); municípios (KMZ do cliente e, na falta, documentos); recebimento do RFP (primeira remessa do cliente); entrega da proposta (Controle de Ofertas); data-base de preços (documentos) |
| Engenharia | Estruturas e peso das torres (Torres), fundações (Suelos), cabo condutor (Condutores e R{n}), para-raios e OPGW (CG), isoladores (Cadenas), travessias (Travessias), topografia (documentos) |
| Escopo dos serviços | Contratada: itens da matriz com responsável ELECNOR; Fornecimento do cliente: itens de Suministros com responsável CLIENTE; Excluído: demais itens com responsável CLIENTE e as exclusões citadas nos documentos |
| Condições comerciais e contratuais | Prazo de execução, marcos, medição, pagamento, garantia, multas, adiantamento e riscos (documentos) |

Valores da planilha usam a extração concluída da planilha vigente do escopo; sem ela, os campos da planilha ficam pendentes com o motivo "sem planilha de custo vigente extraída". Campo com vários valores por linha (tensão, extensão, cabo) mostra cada linha com a sua célula.

### Preenchimento pelos documentos

Botão "Preencher pelos documentos" (tarefa da fila `fill_project_fields`, uma por escopo). Para cada campo de documento há uma pergunta fixa em português; a busca vetorial restrita aos documentos do cliente, vigentes e sem duplicados do escopo traz 8 trechos; a tarefa nova `extract_project_field` da camada de modelos (Anthropic `claude-opus-5-5`, esforço `low`) devolve `{found, value, citations[{passage, quote}]}`. As citações passam pela mesma conferência da consulta; sem citação válida o campo fica pendente com o motivo "não encontrado nos documentos do cliente". O resultado fica em `project_field`, com a data e as chamadas registradas pela camada de modelos (contexto `projectFieldRunId`). Gerar de novo substitui os campos do escopo.

### Localização da linha

Traçados candidatos: KMZ e KML da oportunidade (de qualquer seção: nas pilotos, os eixos estão também nas pastas de custo e de proposta técnica), vigentes, sem duplicados, com eixo. São sugeridos os que têm eixo identificado pelo nome (centerline, "LT") ou cujo arquivo tem nome de LT com tensão ("CRB_LT 500 kV …", "LT-REGIAC-00-230…"), e cujo caminho não indica acessos, canteiros, áreas, vegetação ou licenciamento; o orçamentista marca ou troca (`climate_route`). Para cada traçado escolhido, as coordenadas do eixo são lidas de novo do arquivo original (somente leitura) e o ponto consultado é o ponto no meio do eixo, pela extensão. Sem traçado escolhido, usam-se os municípios (campo de informações gerais), localizados pela API de geocodificação do Open-Meteo, e o ponto é o centro deles; nesse caso não há distância ao eixo. Sem traçado nem municípios, a seção de clima fica pendente.

### Histórico climático

Fonte configurável (`CLIMATE_PROVIDER=open-meteo`, URLs da API de histórico e de geocodificação, `CLIMATE_DAILY_LIMIT=10000`). A consulta pede os dados diários `precipitation_sum` e `wind_gusts_10m_max` (m/s) dos últimos 5 anos civis completos e agrega por mês: chuva média mensal (soma do mês, média dos anos) e rajada máxima média (máximo do mês, média dos anos). Fica guardado em `climate_history` com o ponto pedido, o ponto da grade devolvido, a distância deste ao eixo, o período, a fonte e a data. O mesmo ponto e período não é consultado de novo; as chamadas do dia são contadas e, no limite, a consulta é recusada com aviso. Se a API falhar, a página mostra o último dado gravado e a data da consulta.

Meses críticos: chuva média de 150 mm ou mais (classe "abundante" da `Precip`) e os 3 meses de maior rajada.

### Comentário e comparação

O comentário é montado por regra (sem modelo): o início do cronograma (Info&Cond, `FECHA PREVISTA INICIO CRONOGRAMA`) mais os meses de início e fim de cada atividade de CR{n} dão os meses do calendário de obras civis e fundações (contra a chuva) e de lançamento de cabos (contra o vento); o texto aponta os meses críticos que coincidem e as atividades, com a fonte de cada termo.

A comparação com `Precip` mostra, para cada mês, a chuva média do histórico e a classe de cada linha da planilha; a classe é convertida na faixa do seu texto ("(50 mm - 100 mm)", "(< 50 mm)") e o mês fica destacado quando o histórico cai fora da faixa.

### Situação e documentos-fonte

Situação: revisão vigente, resultado e histórico de revisões do Controle de Ofertas (`forOpportunity`), por escopo; com resultado `ganha`, a data da revisão contratada. Documentos-fonte: os arquivos do inventário do escopo com seção, remessa ou revisão e situação (Analisado, Novo, Alterado · reanalisado, Pendente, Falhou, Fora da análise, Apenas na nuvem). Oportunidade sem análise concluída: a página informa a situação e oferece "Iniciar análise", que põe na fila a análise dos arquivos pendentes.

### Rotas

`GET /opportunities/:id/project?scope=` (seções e campos), `POST /opportunities/:id/project/fields` (preencher pelos documentos), `GET /opportunities/:id/climate?scope=` (traçados candidatos, escolhidos, histórico, comparação e comentário), `PUT /opportunities/:id/climate/routes` (`{scope, documentIds}`), `POST /opportunities/:id/climate` (consultar).

### Tela

Rota `/opportunities/:id/project`; o item Projeto da navegação fica disponível e passa a ser a página aberta ao escolher a oportunidade. O resumo do inventário da visão geral vai para a seção Documentos-fonte. Gráficos de barras em SVG feitos na própria página, com as variáveis do Broadsheet. Nos estudos de leilão, escolha do lote no cabeçalho.

## Risks / Trade-offs

- Termos do plano gratuito do Open-Meteo (uso não comercial) → decisão da empresa, já registrada no levantamento; fonte configurável para troca de plano ou de API.
- O ponto no meio do eixo não representa linhas longas (300 km) → a página mostra o ponto e a distância; o orçamentista pode escolher traçados por trecho.
- Campo preenchido pelo modelo com trecho certo e leitura errada → o valor sempre abre o trecho citado no painel de origem; o modelo não estima valores.
- Pergunta fixa por campo pode não achar o trecho que existe → o campo fica pendente com o motivo, e a Consulta continua disponível.

## Ajustes da verificação com as oportunidades-piloto (30/11/2026)

- **Matriz de condições.** As três planilhas-piloto têm a matriz no mesmo lugar (cabeçalhos em P51, U51 e Z51, valores uma coluna à direita, grupos na coluna E e itens na F), 23 itens em seis grupos. Em IMPUESTOS o valor à direita é a resposta à pergunta (`answer`), não o risco de câmbio. Mapa na versão 2.1.0; as três planilhas vigentes foram extraídas de novo.
- **Escopo padrão.** Num estudo de leilão sem lote escolhido, a página abre o primeiro lote.
- **Clima.** 7 chamadas ao Open-Meteo para os 8 traçados sugeridos das três pilotos (dois traçados da ENGIE têm o mesmo eixo e reaproveitaram o histórico); pontos da grade de 0,9 a 4 km do eixo. A data de início do cronograma vem da Info&Cond da planilha vigente, que na ENGIE é 31/05/2026.
- **Campos dos documentos.** Na ENGIE, 11 dos 12 campos foram achados com trecho conferido e nenhuma citação foi descartada (12 chamadas, 56 mil tokens de entrada, cerca de 1 minuto). As exclusões do escopo não foram encontradas.
- **Origem.** Os 118 campos preenchidos das três pilotos têm origem completa (planilha com aba e célula, documento com arquivo e local, cálculo com cada termo); todo pendente traz o motivo.
