# proposal-dashboard Specification

## Purpose
Apresentar os indicadores financeiros e de produção de uma proposta, em custo e venda, por linha e no total, com a origem de cada número.

## Requirements

### Requirement: Indicadores financeiros
O sistema MUST apresentar a venda do contrato, o custo total, a margem bruta da aba `BDI` ao lado da margem-alvo, o BDI, os impostos e o fluxo de caixa mensal de custo e de venda da proposta.

#### Scenario: Proposta Axia Lote 02
- **WHEN** o dashboard da planilha Axia Lote 02 é aberto
- **THEN** a venda apresentada é de aproximadamente R$ [valor omitido] e o BDI final de [x]%

#### Scenario: Margem-alvo da planilha
- **WHEN** a planilha traz a margem-alvo na aba `K`
- **THEN** o dashboard mostra esse valor como alvo

#### Scenario: Margem-alvo ausente
- **WHEN** a planilha não traz a margem-alvo ou a célula está com erro
- **THEN** o dashboard mostra o alvo padrão de 16% e indica que é o padrão

#### Scenario: Margem da aba BDI
- **WHEN** o dashboard da planilha Engie Asa Branca `R2.v04` é aberto
- **THEN** a margem apresentada é de [x]%

#### Scenario: Fluxo de caixa
- **WHEN** o dashboard é aberto
- **THEN** o fluxo de caixa mostra, por mês, o desembolso de custo e o de venda e o saldo acumulado

### Requirement: Indicadores unitários
O sistema MUST apresentar, em custo e em venda: preço do projeto por km, serviços preliminares por km, fundações por torre, montagem por tonelada e lançamento por km. O indicador de fundações MUST considerar apenas as fundações, sem acessos nem limpeza de faixa.

#### Scenario: Montagem por tonelada
- **WHEN** o dashboard da planilha Engie Asa Branca é aberto na linha 1
- **THEN** o custo de montagem apresentado é de R$ [valor omitido] por tonelada

#### Scenario: Fundações sem obra civil
- **WHEN** o indicador de fundações por torre é calculado
- **THEN** o valor soma apenas os grupos de fundações de `S{n}`
- **AND** não inclui acessos nem limpeza de faixa

#### Scenario: Denominador zero
- **WHEN** uma linha não tem torres ou extensão registradas
- **THEN** o indicador aparece como indisponível

### Requirement: Canteiros
O sistema MUST apresentar o custo e a venda de canteiros.

#### Scenario: Canteiros no total
- **WHEN** o dashboard é aberto
- **THEN** o custo e a venda de canteiros aparecem com a participação no total de serviços

### Requirement: KPIs de atividade
O sistema MUST apresentar, para as atividades de fundações, montagem, lançamento de cabos e grampeação de cabos: unidade, quantidade, número de equipes, meses de início e de fim, produção mensal por equipe, custo unitário e venda unitária.

#### Scenario: Grampeação
- **WHEN** o dashboard é aberto
- **THEN** a atividade de grampeação aparece com quantidade, unidade, equipes, período e valores unitários

#### Scenario: Produção por equipe
- **WHEN** uma atividade tem 196 torres, 2 equipes e 5 meses de duração
- **THEN** a produção apresentada é de 19,6 torres por equipe por mês

### Requirement: Histograma mensal
O sistema MUST apresentar o histograma mensal de mão de obra e de equipamentos em quantidade, por fase da obra, sem conversão para horas.

#### Scenario: Meses da obra
- **WHEN** o dashboard é aberto
- **THEN** cada mês da obra mostra a quantidade de pessoas por fase e a quantidade de equipamentos por tipo

#### Scenario: Unidade informada
- **WHEN** o histograma é apresentado
- **THEN** os eixos indicam pessoas e equipamentos, e não horas

### Requirement: Visão por linha e total
O sistema MUST permitir ver os indicadores do projeto inteiro e de cada linha de transmissão ou trecho.

#### Scenario: Projeto com três trechos
- **WHEN** o usuário seleciona o trecho 2
- **THEN** os indicadores mostrados são os do trecho 2

### Requirement: Origem dos indicadores
O sistema MUST informar, para cada indicador, a aba e a célula de origem, ou a fórmula e as origens quando o indicador for calculado.

#### Scenario: Indicador calculado
- **WHEN** o usuário consulta a origem da venda de lançamento por km
- **THEN** o sistema mostra a venda de lançamento, a extensão e as respectivas origens

### Requirement: Link na página do projeto
O sistema MUST apresentar na página do projeto um link para o dashboard-resumo da proposta.

#### Scenario: Dashboard disponível
- **WHEN** a planilha de custo vigente foi extraída
- **THEN** o link abre o dashboard da mesma oportunidade
