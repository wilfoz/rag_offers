# supplier-quotes Specification

## Purpose
Extrair as cotações de fornecedores e subcontratados de uma oportunidade e compará-las por item (material ou serviço) e por fornecedor, considerando preço, impostos e frete.

## Requirements

### Requirement: Cotações recebidas
O sistema MUST localizar as cotações recebidas da oportunidade, agrupá-las por categoria (a pasta abaixo de `Recebido` ou `Fornecimentos`) e por fornecedor, e MUST usar a revisão mais recente de cada fornecedor, mantendo as anteriores visíveis.

#### Scenario: Revisões da mesma cotação
- **WHEN** um fornecedor enviou a proposta e duas revisões (por exemplo, `Proposta.pdf`, `Proposta - Rev01.pdf` e `Proposta - Rev02.pdf`)
- **THEN** a comparação usa a Rev02 e as anteriores aparecem como superadas

#### Scenario: Proposta técnica sem preços
- **WHEN** o arquivo do fornecedor é a proposta técnica, sem preços
- **THEN** ele aparece na lista do fornecedor sem entrar na comparação

### Requirement: Extração da cotação
O sistema MUST extrair de cada cotação em PDF o fornecedor, a data, a validade, os itens com unidade, quantidade e preço unitário, os impostos e o frete.

#### Scenario: Cotação sem imposto informado
- **WHEN** a cotação não informa se os impostos estão incluídos
- **THEN** o campo fica como não informado e o item é sinalizado

### Requirement: Normalização de itens
O sistema MUST associar os itens de fornecedores diferentes da mesma categoria ao mesmo item (material ou serviço) e à mesma unidade antes de comparar, e MUST apresentar para confirmação as associações incertas.

#### Scenario: Unidades diferentes
- **WHEN** um fornecedor cota por tonelada e outro por quilograma
- **THEN** os preços são convertidos para a mesma unidade

#### Scenario: Material ambíguo
- **WHEN** a descrição não permite identificar o material com segurança
- **THEN** a associação é apresentada ao usuário para confirmação

### Requirement: Base de comparação
O sistema MUST comparar os preços na mesma base, somando preço, impostos e frete, e MUST informar a base usada.

#### Scenario: Frete não incluído
- **WHEN** uma cotação não inclui frete e outra inclui
- **THEN** o ranking mostra os dois valores com a observação da diferença de condição

### Requirement: Ranking por item e por fornecedor
O sistema MUST apresentar, por item (material ou serviço), os fornecedores do mais barato ao mais caro, e, por fornecedor, o total dos itens cotados, dentro de cada categoria.

#### Scenario: Três cotações para o mesmo material
- **WHEN** três fornecedores cotaram o mesmo item
- **THEN** o ranking lista os três em ordem crescente de preço na base de comparação

#### Scenario: Item não cotado
- **WHEN** um fornecedor não cotou um item
- **THEN** o item aparece como não cotado para esse fornecedor e o total é marcado como parcial

### Requirement: Origem do item cotado
O sistema MUST permitir abrir, a partir de cada linha do ranking, a página do PDF de onde o item foi extraído.

#### Scenario: Linha do ranking
- **WHEN** o usuário clica numa linha do ranking
- **THEN** o painel de origem mostra o arquivo da cotação e a página do item

### Requirement: Validade
O sistema MUST sinalizar as cotações com validade vencida na data da consulta.

#### Scenario: Cotação vencida
- **WHEN** a validade da cotação é anterior à data da consulta
- **THEN** a cotação aparece sinalizada como vencida

### Requirement: Decisão do orçamentista
O sistema MUST apresentar o ranking como apoio e MUST NOT selecionar o fornecedor nem alterar a planilha de custo.

#### Scenario: Ranking apresentado
- **WHEN** o ranking é gerado
- **THEN** nenhum preço da planilha de custo é alterado
