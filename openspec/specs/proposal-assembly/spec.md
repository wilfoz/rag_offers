# proposal-assembly Specification

## Purpose
Montar a Proposta Técnica e a Proposta Comercial de uma oportunidade a partir de um template, registrar o que foi preenchido e o que falta, e revisar a proposta quando houver novas informações.

## Requirements

### Requirement: Proposta existente
O sistema MUST verificar se a oportunidade já tem proposta e, quando tiver, MUST apenas analisá-la e gerar a página e o dashboard, sem alterá-la.

#### Scenario: Proposta já entregue
- **WHEN** a oportunidade tem arquivos em `Proposta Entregue`
- **THEN** o sistema analisa a proposta, gera a página e o dashboard e não cria nova proposta

### Requirement: Indicação do template
O sistema MUST pedir ao usuário que indique o template quando a oportunidade não tiver proposta.

#### Scenario: Sem proposta
- **WHEN** o usuário pede para verificar a proposta de uma oportunidade sem proposta
- **THEN** o sistema solicita o template da Proposta Técnica e o da Proposta Comercial

### Requirement: Montagem a partir do template
O sistema MUST preencher o template com as informações disponíveis na base e MUST gravar o resultado como novo arquivo, com o nome no padrão da empresa.

#### Scenario: Tabela de características
- **WHEN** a Proposta Técnica é montada
- **THEN** a tabela de características da linha é preenchida com os dados da planilha de custo

#### Scenario: Valores de exemplo do template
- **WHEN** um campo do template traz valor de exemplo e a base não tem o dado
- **THEN** o valor de exemplo é substituído por um marcador de pendência

### Requirement: Pasta de destino
O sistema MUST gravar os arquivos gerados na pasta de destino escolhida pelo usuário e MUST NOT sobrescrever um arquivo existente.

#### Scenario: Destino informado
- **WHEN** o usuário indica a pasta de destino
- **THEN** a proposta e as suas revisões são gravadas nessa pasta

#### Scenario: Arquivo já existe
- **WHEN** já existe na pasta de destino um arquivo com o mesmo nome
- **THEN** o sistema não grava e pede ao usuário um novo nome ou uma nova revisão

### Requirement: Planilha de preços e cronograma do cliente
O sistema MUST usar como modelo da planilha de preços e do cronograma os arquivos fornecidos pelo cliente no RFP da oportunidade.

#### Scenario: RFP com planilha de preços
- **WHEN** os documentos do cliente incluem uma planilha de preços
- **THEN** o sistema preenche uma cópia dessa planilha

#### Scenario: RFP sem modelo
- **WHEN** os documentos do cliente não trazem modelo de planilha de preços ou de cronograma
- **THEN** o item fica pendente na página do projeto

### Requirement: Histograma da proposta
O sistema MUST gerar o histograma da proposta a partir das abas `H1` a `H5` da planilha de custo vigente.

#### Scenario: Projeto com três linhas
- **WHEN** a planilha tem três linhas de transmissão
- **THEN** o histograma reúne os dados de `H1`, `H2` e `H3`

### Requirement: Registro de preenchimento e pendências
O sistema MUST registrar na página do projeto cada campo preenchido, com a fonte, e cada campo pendente.

#### Scenario: Marcador restante
- **WHEN** o documento montado ainda contém marcador não preenchido
- **THEN** o campo aparece na lista de pendências da página

### Requirement: Preços com e sem REIDI
O sistema MUST preencher a tabela de preços da Proposta Comercial com os valores das planilhas classificadas como com REIDI e sem REIDI.

#### Scenario: Só uma versão disponível
- **WHEN** só existe a planilha com REIDI
- **THEN** a coluna sem REIDI fica pendente

### Requirement: Revisão com informações complementares
O sistema MUST revisar a proposta quando o usuário indicar arquivos complementares, MUST gerar nova revisão sem sobrescrever a anterior e MUST listar o que mudou.

#### Scenario: Nova remessa do cliente
- **WHEN** o usuário indica uma nova remessa de documentos
- **THEN** o sistema gera a revisão seguinte da proposta e a lista de alterações

#### Scenario: Pendência resolvida
- **WHEN** o arquivo complementar traz um dado que estava pendente
- **THEN** o campo é preenchido e sai da lista de pendências

### Requirement: Revisão humana
O sistema MUST identificar toda proposta montada como minuta para revisão e MUST NOT marcá-la como entregue.

#### Scenario: Minuta gerada
- **WHEN** a montagem termina
- **THEN** a proposta fica com situação `minuta` até que o usuário a aprove
