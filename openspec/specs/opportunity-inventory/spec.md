# opportunity-inventory Specification

## Purpose
Manter o inventário das pastas de propostas: quais oportunidades existem, quais arquivos cada uma tem, o que já foi analisado e qual é o arquivo vigente de estudo de custo.

## Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura. O usuário MUST escolher a pasta navegando pelas pastas reais do computador, a partir das unidades (ou dos locais configurados), sem digitar o caminho, e a navegação MUST NOT sair desses locais. Os atalhos de pasta do Google Drive MUST aparecer como pastas que abrem o destino. O formulário MUST mostrar o caminho real da pasta. O sistema MUST NOT registrar uma pasta que contém uma pasta raiz já registrada ou que está dentro de uma, nem pasta que contém a pasta de destino ou a de templates.

#### Scenario: Pasta válida
- **WHEN** o usuário navega até uma pasta e a registra
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** a pasta escolhida deixa de existir ou não pode ser lida antes do registro
- **THEN** o sistema recusa o registro e informa o motivo

#### Scenario: Navegação pelas pastas
- **WHEN** o usuário abre a navegação
- **THEN** o sistema mostra as unidades do computador (por exemplo `C:\` e `G:\`), permite entrar numa pasta, voltar pela trilha de navegação e atualizar a lista
- **AND** o campo "Pasta a registrar" mostra o caminho real, por exemplo `G:\Meu Drive\BASE`

#### Scenario: Atalho de pasta do Google Drive
- **WHEN** a pasta aberta é `G:\Meu Drive` e contém o atalho `BRA-2026.lnk`, cujo destino é `G:\.shortcut-targets-by-id\1ChV…\BRA-2026`
- **THEN** a lista mostra `BRA-2026` marcada como atalho do Drive, e abri-la leva a `G:\.shortcut-targets-by-id\1ChV…\BRA-2026`

#### Scenario: Pasta já registrada
- **WHEN** a lista mostra uma pasta que já é pasta raiz registrada, mesmo escrita com outra caixa
- **THEN** a pasta aparece marcada como registrada
- **AND** registrá-la de novo só inicia um novo inventário

#### Scenario: Caminho fora da raiz de navegação
- **WHEN** a listagem é pedida para um caminho fora das unidades ou locais configurados, ou com `..`
- **THEN** o sistema recusa a listagem e não mostra pastas fora deles

#### Scenario: Pasta que contém uma pasta registrada
- **WHEN** o usuário tenta registrar `G:\Propostas` e `G:\Propostas\BRA-2026` já está registrada
- **THEN** o sistema recusa o registro, informa a pasta registrada que está dentro dela e não inicia inventário

#### Scenario: Pasta dentro de uma pasta registrada
- **WHEN** o usuário tenta registrar `G:\Propostas\BRA-2026\004-2026` e `G:\Propostas\BRA-2026` já está registrada
- **THEN** o sistema recusa o registro e informa a pasta registrada que a contém

#### Scenario: Pasta que contém a pasta de destino
- **WHEN** o usuário tenta registrar `C:\` e a pasta de destino dos arquivos gerados está dentro dela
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
