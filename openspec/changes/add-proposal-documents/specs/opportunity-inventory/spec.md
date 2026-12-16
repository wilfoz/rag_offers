## MODIFIED Requirements

### Requirement: Análise incremental
O sistema MUST marcar cada arquivo como novo, inalterado, alterado ou removido a cada inventário e MUST encaminhar para análise apenas os novos e os alterados que estejam anexados à proposta. Os arquivos não anexados MUST continuar registrados no inventário, sem entrar na fila de análise.

#### Scenario: Nada mudou
- **WHEN** o inventário é repetido sem alterações na pasta
- **THEN** nenhum arquivo é encaminhado para análise

#### Scenario: Arquivo alterado
- **WHEN** um arquivo já analisado tem tamanho ou data de modificação diferentes
- **THEN** o sistema o marca como alterado e mantém o registro da análise anterior

#### Scenario: Arquivo anexado alterado
- **WHEN** um documento anexado à proposta e já analisado tem o conteúdo alterado na pasta
- **THEN** o inventário o marca como alterado e põe a nova análise na fila

#### Scenario: Arquivo novo não anexado
- **WHEN** o inventário encontra um arquivo novo que não está anexado à proposta
- **THEN** o arquivo é registrado como novo, fica a analisar se for anexado e não entra na fila

#### Scenario: Primeiro inventário de uma pasta
- **WHEN** uma pasta raiz é registrada e inventariada pela primeira vez
- **THEN** todas as oportunidades e arquivos são registrados e nenhuma análise entra na fila

### Requirement: Arquivo vigente de estudo de custo
O sistema MUST permitir que o usuário indique, por oportunidade, o arquivo vigente de estudo de custo, e MUST NOT escolher um arquivo vigente por conta própria. Indicar um arquivo vigente MUST substituir a planilha-modelo escolhida para o mesmo escopo.

#### Scenario: Várias versões na pasta
- **WHEN** a pasta de planilha de custo tem mais de um arquivo `Calculo LT`
- **THEN** o sistema lista os arquivos e pede ao usuário que indique o vigente

#### Scenario: Variantes com e sem REIDI
- **WHEN** o usuário indica um arquivo vigente
- **THEN** o sistema permite classificá-lo como versão com REIDI ou sem REIDI

#### Scenario: Lotes de um estudo de leilão
- **WHEN** a oportunidade é um estudo de leilão e a seção de estudo de custo tem uma subpasta por lote, como `4 - Estudo de Custo/Lote 04` e `4 - Estudo de Custo/Lote 02 (AXIA)`
- **THEN** o sistema trata cada subpasta como um escopo próprio e registra o arquivo vigente de cada lote em separado

#### Scenario: Vigente indicado onde havia modelo
- **WHEN** o usuário indica o arquivo vigente de um escopo que tinha uma planilha-modelo escolhida
- **THEN** o modelo daquele escopo deixa de valer e só o arquivo vigente é mostrado como planilha da proposta
