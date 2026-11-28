# opportunity-inventory Specification

## Purpose
Manter o inventário das pastas de propostas: quais oportunidades existem, quais arquivos cada uma tem, o que já foi analisado e qual é o arquivo vigente de estudo de custo.

## Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura.

#### Scenario: Pasta válida
- **WHEN** o usuário informa uma pasta raiz existente
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** o usuário informa um caminho que não existe ou não pode ser lido
- **THEN** o sistema recusa o registro e informa o motivo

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
