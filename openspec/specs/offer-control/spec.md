# offer-control Specification

## Purpose
Importar o Controle de Ofertas e associar a cada oportunidade o histórico de revisões entregues, a situação vigente e o resultado da oferta.

## Requirements

### Requirement: Importação do controle
O sistema MUST importar os registros da aba `PROGRAMACIÓN`, com ano, código, área, cliente, projeto, data de entrega, observações e situação, MUST ler o arquivo sem alterá-lo e MUST registrar a origem (arquivo, aba e linha) de cada registro.

#### Scenario: Arquivo com nova data no nome
- **WHEN** o usuário indica um arquivo do Controle de Ofertas com data diferente no nome
- **THEN** o sistema importa o arquivo e atualiza os registros existentes sem duplicá-los

#### Scenario: Cabeçalho repetido
- **WHEN** a aba traz o cabeçalho de novo no meio dos dados
- **THEN** a linha repetida não é importada como registro

#### Scenario: Revisões na mesma data
- **WHEN** dois registros têm o mesmo ano, código e data de entrega
- **THEN** os dois são importados como registros distintos

### Requirement: Ligação com a oportunidade
O sistema MUST associar cada registro à oportunidade do inventário pelo ano e pelo código, e MUST listar os registros sem oportunidade correspondente.

#### Scenario: Código com pasta
- **WHEN** o registro tem ano 2026 e código 50
- **THEN** ele é associado à oportunidade `2026-050`

#### Scenario: Código sem pasta
- **WHEN** não existe pasta para o ano e o código do registro
- **THEN** o registro é mantido e listado como sem oportunidade

#### Scenario: Código composto
- **WHEN** o registro tem ano 2026 e código `70-2`
- **THEN** ele é associado à oportunidade `2026-070`, com o código composto preservado

#### Scenario: Lote de estudo de leilão
- **WHEN** a pasta `004-2026` tem o lote `Lote 02 (AXIA)` e o controle tem, em 2026, um registro da AXIA cujo projeto cita "Leilão 004/2026" e "Lote 2"
- **THEN** o registro é associado ao lote `Lote 02 (AXIA)` da oportunidade `004-2026`

#### Scenario: Lote ambíguo
- **WHEN** mais de um código do controle atende à regra de um lote
- **THEN** nenhum é associado e o lote é apresentado como ambíguo, com os códigos candidatos

### Requirement: Situação vigente e resultado
O sistema MUST determinar a situação vigente de cada oportunidade pelo registro marcado como revisão atual e MUST classificar o resultado como ganha, perdida, encerrada ou em andamento.

#### Scenario: Oferta contratada
- **WHEN** o registro vigente tem situação `PRESENTADA CONTRATADA`
- **THEN** o resultado da oportunidade é `ganha`

#### Scenario: Oferta negada
- **WHEN** o registro vigente tem situação `DENEGADA`
- **THEN** o resultado da oportunidade é `perdida`

#### Scenario: Oferta desistida
- **WHEN** o registro vigente tem situação `DESESTIMADA`, `DESCARTADA`, `ANULADA` ou `PROYECTO PARALIZADO`
- **THEN** o resultado da oportunidade é `encerrada`

#### Scenario: Mais de um registro vigente
- **WHEN** dois registros da mesma oportunidade estão marcados como revisão atual
- **THEN** vale o de data de entrega mais recente e o sistema informa a duplicidade

### Requirement: Histórico de revisões
O sistema MUST manter todas as revisões entregues de uma oportunidade, em ordem de data.

#### Scenario: Oportunidade com seis revisões
- **WHEN** o controle tem seis registros para a mesma oportunidade
- **THEN** o sistema apresenta as seis revisões com data, situação e observações
