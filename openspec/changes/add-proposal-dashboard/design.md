# Design

## Context

A extração da planilha vigente (`add-cost-workbook-extraction`) guarda, com a célula de origem: grupos de custo e venda de `RT` e `R{n}`, atividades de `S{n}` (com o bloco normalizado de venda), cronograma de `CR{n}`, histogramas de `HT` e `H{n}`, desembolsos de `DT` e `D{n}`, indicadores de `RT`, `R{n}`, `BDI` e `K`, e os dados de engenharia (`Torres`). A origem de cada indicador do dashboard está em `docs/mapeamento-calculo-lt.md` (seção 4), e as decisões do orçamentista em `docs/extracao-planilha-custo.md` (seção 5): montagem por tonelada de `R{n}`, desembolso do mês = fração × total, histograma em quantidade, margem-alvo de `K` ou 16%.

## Goals / Non-Goals

**Goals:** dashboard por oportunidade (e por lote, nos estudos de leilão) com os blocos do protótipo, no projeto e em cada linha, cada número com a célula ou a fórmula e as origens; indisponível com o motivo quando falta dado ou o denominador é zero; link na página do projeto.

**Non-Goals:** comparação entre propostas; dashboard sobre a carga inicial (`base.json`) sem planilha extraída; conversão do histograma para horas.

## Decisions

### Módulo e rota

`backend/src/modules/proposal-dashboard`, em camadas: o domínio calcula os indicadores a partir dos dados extraídos (funções puras, testadas sem banco); a infraestrutura lê a extração concluída da planilha vigente do escopo. `GET /opportunities/:id/dashboard?scope=` devolve a planilha usada e uma visão por linha mais a do projeto, já calculadas. Sem extração da planilha vigente, a rota responde com a pendência ("sem planilha de custo vigente extraída"). A origem dos valores usa o mesmo formato do painel (planilha, cálculo com termos), em `shared/domain/value-source.ts`, compartilhado com a página do projeto.

### Indicadores

| Indicador | Projeto | Linha n |
|---|---|---|
| Venda do contrato | `BDI` "Venta contrato" | `R{n}` "TOTAL EPC", coluna S |
| Custo total | `RT` "TOTAL EPC", coluna D (custo neto) | `R{n}` "TOTAL EPC", coluna D |
| Margem bruta | `BDI` "Margen y beneficio bruto", % | indisponível: só no projeto |
| Margem-alvo | `K` "MARGEN ESPAÑA", coluna do resumo; sem ela ou com erro, 16% (padrão, indicado) | `K`, coluna da linha |
| BDI | `BDI` "BDI Final", % e valor | indisponível: só no projeto |
| Impostos | `BDI` "Impuestos (ISS…)", valor e % | indisponível: só no projeto |
| Fluxo de caixa | `DT`, quadro COSTE/VENTA, linhas TOTAL: fração do mês × total; saldo acumulado venda − custo | `D{n}`, mesmo quadro |
| Projeto por km | `RT` "TOTAL (incl. IMPUESTOS)", colunas G e H | `R{n}`, mesma linha |
| Preliminares por km | `RT` "PRELIMINARES" (D e S) ÷ extensão de `RT` | `R{n}` ÷ extensão de `R{n}` |
| Fundações por torre | soma dos itens dos grupos "FUNDACIONES TIPO …" de `S{n}` (custo total e venda normalizada) ÷ torres (`Torres`), sem acessos nem limpeza | idem, só a linha |
| Montagem por tonelada | custo: `RT` "MONTAJE TORRES" D ÷ peso (`Torres`); venda: coluna S ÷ peso | custo: `R{n}` "Montaje/ton"; venda: `R{n}` "MONTAJE TORRES" S ÷ peso da linha |
| Lançamento por km | custo: `RT` "TENDIDO" D ÷ extensão; venda: S ÷ extensão | custo: `R{n}` "Tendido/km"; venda: `R{n}` "TENDIDO" S ÷ extensão |
| Canteiros | `RT` "PATIOS Y ALMACENES" (D e S); participação = venda ÷ venda do "SUBTOTAL SERVICIOS" | `R{n}`, mesma regra |

Denominador zero ou ausente, ou valor com erro de fórmula: o indicador fica indisponível, com o motivo. Valores calculados levam a fórmula e cada termo com a célula.

### KPIs de atividade

Por linha, as atividades do cronograma `CR{n}` dos grupos de fundações, montagem de torres, lançamento de condutores e grampeação: unidade, quantidade, equipes e meses de início e fim vêm de `CR{n}`; a produção mensal por equipe é quantidade ÷ (equipes × meses, contando o mês de início e o de fim). Custo e venda unitários vêm da atividade de `S{n}` de mesmo nome (sem acento e sem diferença de caixa) ou, sem ela, da atividade da mesma família ("ENGRAPADO", "LANZAMIENTO DE CONDUCTORES"): custo total ÷ quantidade e venda normalizada ÷ quantidade, na unidade de `S{n}`. Atividade sem equipe ou sem meses fica sem produção, com o motivo; sem correspondência em `S{n}`, sem valores unitários. Na visão do projeto, a tabela junta as linhas, identificando cada uma.

### Histograma

`HT` (projeto) ou `H{n}` (linha): pessoas por mês por fase (bloco de mão de obra por atividade: indiretos, preliminares, obras civis, montagem, lançamento, comissionamento), o total de mão de obra e a tabela de equipamentos por mês, em quantidade. Os meses mostrados vão do primeiro ao último com algum valor.

### Tela

Rota `/opportunities/:id/dashboard`; o item Dashboard da navegação fica disponível e o botão "Abrir dashboard" da página do projeto passa a abrir a tela quando a planilha vigente do escopo está extraída. Cabeçalho com o arquivo, a revisão, o REIDI (`RT`) e a data da extração; seleção Projeto, Linha 1, Linha 2…; nos estudos de leilão, a escolha do lote. Gráficos de barras em HTML e CSS com as variáveis do Broadsheet.

## Risks / Trade-offs

- Correspondência entre `CR{n}` e `S{n}` por nome pode falhar em planilhas com nomes diferentes → a linha mostra "sem correspondência em S{n}"; os valores do cronograma continuam.
- Indicadores por linha que a planilha só tem no projeto (margem, BDI, impostos) → aparecem indisponíveis, com o motivo, em vez de rateados.
- Valores gravados na planilha podem estar defasados se ela foi salva sem recalcular → o cabeçalho mostra a data de modificação e a extração.

## Verificação com as planilhas-piloto (01/12/2026)

Valores de controle do mapeamento (seção 5) conferidos no dashboard:

| | ENGIE R2.v04 | Celeo Lote 4 | Axia Lote 02 |
|---|---|---|---|
| Venda do contrato | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Custo total (RT) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Margem bruta (BDI) | [x]% | [x]% | [x]% |
| BDI final | [x]% | [x]% | [x]% |
| Montagem por t, linha 1 (custo) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Lançamento por km, linha 1 (custo) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |

A margem-alvo de `K` (resumo) é [x]% na ENGIE, [x]% no Lote 4 e [x]% na Axia. O fluxo de caixa usa o desembolso total de `DT` (custo com DIFAL), por isso o custo desembolsado (R$ [valor omitido] na ENGIE) é um pouco maior que o custo neto de `RT`. Nos KPIs, as atividades de escavação e as auxiliares de fundação não têm atividade de mesmo nome em `S{n}` e aparecem sem valores unitários; a preparação e concretagem, a montagem, o lançamento de condutores e a grampeação têm correspondência.
