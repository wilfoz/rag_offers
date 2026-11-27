## Purpose

Importar o Controle de Ofertas e associar a cada oportunidade o histórico de revisões entregues, a situação vigente e o resultado da oferta.

## ADDED Requirements

### Requirement: Importação do controle
O sistema MUST importar os registros da aba `PROGRAMACIÓN`, com ano, código, área, cliente, projeto, data de entrega, observações e situação.

#### Scenario: Arquivo com nova data no nome
- **WHEN** o usuário indica um arquivo do Controle de Ofertas com data diferente no nome
- **THEN** o sistema importa o arquivo e atualiza os registros existentes sem duplicá-los

### Requirement: Ligação com a oportunidade
O sistema MUST associar cada registro à oportunidade do inventário pelo ano e pelo código, e MUST listar os registros sem oportunidade correspondente.

#### Scenario: Código com pasta
- **WHEN** o registro tem ano 2026 e código 50
- **THEN** ele é associado à oportunidade `2026-050`

#### Scenario: Código sem pasta
- **WHEN** não existe pasta para o ano e o código do registro
- **THEN** o registro é mantido e listado como sem oportunidade

### Requirement: Situação vigente e resultado
O sistema MUST determinar a situação vigente de cada oportunidade pelo registro marcado como revisão atual e MUST classificar o resultado como ganha, perdida ou em andamento.

#### Scenario: Oferta contratada
- **WHEN** o registro vigente tem situação `PRESENTADA CONTRATADA`
- **THEN** o resultado da oportunidade é `ganha`

#### Scenario: Oferta negada
- **WHEN** o registro vigente tem situação `DENEGADA`
- **THEN** o resultado da oportunidade é `perdida`

### Requirement: Histórico de revisões
O sistema MUST manter todas as revisões entregues de uma oportunidade, em ordem de data.

#### Scenario: Oportunidade com seis revisões
- **WHEN** o controle tem seis registros para a mesma oportunidade
- **THEN** o sistema apresenta as seis revisões com data, situação e observações
