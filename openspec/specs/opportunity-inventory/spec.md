# opportunity-inventory Specification

## Purpose
Manter o inventário das pastas de propostas: quais oportunidades existem, quais arquivos cada uma tem, o que já foi analisado e qual é o arquivo vigente de estudo de custo.

## Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura. O usuário MUST escolher a pasta navegando pelas pastas do servidor, a partir da pasta de propostas montada, sem digitar o caminho, e a navegação MUST NOT sair dessa pasta. O sistema MUST NOT registrar uma pasta que contém uma pasta raiz já registrada ou que está dentro de uma.

#### Scenario: Pasta válida
- **WHEN** o usuário navega até uma pasta e a registra
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** a pasta escolhida deixa de existir ou não pode ser lida antes do registro
- **THEN** o sistema recusa o registro e informa o motivo

#### Scenario: Navegação pelas pastas
- **WHEN** o usuário abre o formulário de registro
- **THEN** o sistema mostra as subpastas da pasta de propostas montada, permite entrar numa subpasta e voltar pela trilha de navegação

#### Scenario: Pasta já registrada
- **WHEN** a lista mostra uma pasta que já é pasta raiz registrada
- **THEN** a pasta aparece marcada como registrada
- **AND** registrá-la de novo só inicia um novo inventário

#### Scenario: Caminho fora da raiz de navegação
- **WHEN** a listagem é pedida para um caminho fora da pasta de propostas montada (por exemplo com `..`)
- **THEN** o sistema recusa a listagem e não mostra pastas fora dela

#### Scenario: Pasta que contém uma pasta registrada
- **WHEN** o usuário tenta registrar `/data/proposals` e `/data/proposals/BRA-2026` já está registrada
- **THEN** o sistema recusa o registro, informa a pasta registrada que está dentro dela e não inicia inventário

#### Scenario: Pasta dentro de uma pasta registrada
- **WHEN** o usuário tenta registrar `/data/proposals/BRA-2026/004-2026` e `/data/proposals/BRA-2026` já está registrada
- **THEN** o sistema recusa o registro e informa a pasta registrada que a contém

### Requirement: Identificação de oportunidades
O sistema MUST reconhecer cada subpasta de primeiro nível como uma oportunidade e MUST extrair do nome o código, o tipo, o cliente e o empreendimento quando o nome seguir o padrão `AAAA-NNN - TIPO - CLIENTE - EMPREENDIMENTO`.

#### Scenario: Nome no padrão
- **WHEN** a pasta se chama `2026-050 - LT - ENGIE - Asa Branca`
- **THEN** o sistema registra código `2026-050`, tipo `LT`, cliente `ENGIE` e empreendimento `Asa Branca`

#### Scenario: Estudo de leilão
- **WHEN** a pasta se chama `004-2026`
- **THEN** o sistema registra a oportunidade como estudo de leilão e deixa cliente e empreendimento como pendentes

### Requirement: Inventário de arquivos
O sistema MUST registrar, para cada arquivo, caminho, tamanho, data de modificação, extensão e a seção da pasta em que se encontra.

#### Scenario: Arquivo em Proposta Entregue
- **WHEN** um arquivo está em `5 - Proposta Entregue/5.4 - 03.06.2026 R1`
- **THEN** o sistema registra a seção `Proposta Entregue`, a data `03/06/2026` e a revisão `R1`

### Requirement: Análise incremental
O sistema MUST marcar cada arquivo como novo, inalterado, alterado ou removido a cada inventário e MUST encaminhar para análise apenas os novos e os alterados.

#### Scenario: Nada mudou
- **WHEN** o inventário é repetido sem alterações na pasta
- **THEN** nenhum arquivo é encaminhado para análise

#### Scenario: Arquivo alterado
- **WHEN** um arquivo já analisado tem tamanho ou data de modificação diferentes
- **THEN** o sistema o marca como alterado e mantém o registro da análise anterior

### Requirement: Arquivo vigente de estudo de custo
O sistema MUST permitir que o usuário indique, por oportunidade, o arquivo vigente de estudo de custo, e MUST NOT escolher um arquivo vigente por conta própria.

#### Scenario: Várias versões na pasta
- **WHEN** a pasta de planilha de custo tem mais de um arquivo `Calculo LT`
- **THEN** o sistema lista os arquivos e pede ao usuário que indique o vigente

#### Scenario: Variantes com e sem REIDI
- **WHEN** o usuário indica um arquivo vigente
- **THEN** o sistema permite classificá-lo como versão com REIDI ou sem REIDI

#### Scenario: Lotes de um estudo de leilão
- **WHEN** a oportunidade é um estudo de leilão e a seção de estudo de custo tem uma subpasta por lote, como `4 - Estudo de Custo/Lote 04` e `4 - Estudo de Custo/Lote 02 (AXIA)`
- **THEN** o sistema trata cada subpasta como um escopo próprio e registra o arquivo vigente de cada lote em separado

### Requirement: Arquivos fora da análise
O sistema MUST inventariar os arquivos DWG sem encaminhá-los para análise de conteúdo.

#### Scenario: DWG na pasta do cliente
- **WHEN** o inventário encontra um arquivo `.dwg`
- **THEN** o arquivo é registrado com a situação `fora da análise`
