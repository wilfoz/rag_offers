# climate-history Specification

## Purpose
Obter e guardar o histórico mensal de chuva e de vento da região atravessada pela linha, para apoiar o planejamento da obra.

## Requirements

### Requirement: Localização da linha
O sistema MUST determinar a localização da linha pelo traçado em KMZ ou, na falta dele, pelos municípios informados nos documentos.

#### Scenario: Sem localização
- **WHEN** não há KMZ nem municípios identificados
- **THEN** a seção de clima aparece como pendente

### Requirement: Chuva e vento
O sistema MUST obter da API Open-Meteo o histórico mensal de precipitação e de rajada máxima de vento dos últimos 5 anos para a localização da linha e MUST registrar a fonte, o período e o ponto consultado.

#### Scenario: Consulta bem-sucedida
- **WHEN** a localização é conhecida
- **THEN** a página mostra a chuva média mensal e a rajada máxima média por mês, com os meses críticos destacados
- **AND** informa a distância do ponto consultado ao eixo da linha

#### Scenario: Limite do plano gratuito
- **WHEN** a consulta de uma oportunidade já foi feita e gravada
- **THEN** o sistema reutiliza o dado gravado e não repete a chamada à API

#### Scenario: API indisponível
- **WHEN** a API não responde
- **THEN** o sistema mantém o último dado gravado e informa a data da consulta

### Requirement: Leitura dos meses críticos
O sistema MUST apresentar um comentário que relaciona os meses críticos de chuva e de vento com os períodos das atividades no cronograma da planilha de custo.

#### Scenario: Lançamento em meses de vento
- **WHEN** os meses de maior rajada coincidem com o período de lançamento de cabos do cronograma
- **THEN** o comentário aponta a coincidência e os meses

### Requirement: Comparação com a premissa de custo
O sistema MUST apresentar, ao lado do histórico, a classe de chuva mensal adotada na aba `Precip` da planilha de custo.

#### Scenario: Premissa diferente do histórico
- **WHEN** a classe de chuva da planilha difere da faixa do histórico num mês
- **THEN** o mês é destacado
