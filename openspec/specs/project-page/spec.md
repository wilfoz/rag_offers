# project-page Specification

## Purpose
Apresentar numa única página todas as informações de uma oportunidade, com a fonte de cada dado e o que ainda está pendente.

## Requirements

### Requirement: Seções da página
O sistema MUST apresentar, por oportunidade, as seções: informações gerais, engenharia, escopo dos serviços, condições comerciais e contratuais, histórico climático, situação da proposta e documentos-fonte.

#### Scenario: Oportunidade analisada
- **WHEN** o usuário seleciona uma oportunidade já analisada
- **THEN** a página é carregada com todas as seções

#### Scenario: Oportunidade não analisada
- **WHEN** o usuário seleciona uma oportunidade ainda não analisada
- **THEN** o sistema informa a situação e oferece iniciar a análise

### Requirement: Fonte de cada informação
O sistema MUST mostrar a fonte de cada informação da página pelo painel de origem, MUST apresentar como pendente o campo sem fonte, com o motivo, e MUST mostrar em cada seção o número de campos e de pendentes.

#### Scenario: Campo sem fonte
- **WHEN** o tipo de isolador não foi encontrado em nenhum documento
- **THEN** o campo aparece como pendente, com o motivo

### Requirement: Documentos-fonte
O sistema MUST listar os documentos da oportunidade com seção, remessa ou revisão e situação da análise.

#### Scenario: Arquivo fora da análise
- **WHEN** a oportunidade tem um arquivo DWG
- **THEN** ele aparece na lista com a situação `Fora da análise`

### Requirement: Escopo e responsabilidades
O sistema MUST apresentar o que é responsabilidade do cliente e o que é da contratada, a partir da matriz de `Info&Cond` e dos documentos do cliente.

#### Scenario: Suprimento pelo cliente
- **WHEN** a planilha indica que as estruturas metálicas são fornecidas pelo cliente
- **THEN** a seção de escopo lista as estruturas como fornecimento do cliente

### Requirement: Situação e resultado
O sistema MUST apresentar a situação vigente e o histórico de revisões da oportunidade conforme o Controle de Ofertas.

#### Scenario: Oferta contratada
- **WHEN** a oportunidade tem resultado `ganha`
- **THEN** a página mostra a situação e a data da revisão contratada
