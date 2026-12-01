# cost-workbook-extraction Specification

## Purpose
Ler a planilha de custo `Calculo LT` vigente de uma oportunidade e gravar na base os dados por linha e os totais, com custo, venda e a célula de origem de cada valor.

## Requirements

### Requirement: Leitura sem alteração
O sistema MUST ler a planilha de custo em modo somente leitura, a partir dos valores gravados, e MUST NOT executar macros nem salvar o arquivo.

#### Scenario: Planilha com macros
- **WHEN** o arquivo vigente é um `.xlsm` com macros
- **THEN** o sistema extrai os valores gravados
- **AND** o arquivo original permanece com o mesmo tamanho e a mesma data de modificação

### Requirement: Linhas do projeto
O sistema MUST extrair da aba `Datos` cada linha de transmissão ou trecho com número, tensão, nome e extensão, MUST usar a extensão de `R{n}` como fonte oficial da extensão da linha n, guardando a de `Datos` para conferência e como alternativa quando `R{n}` não traz a extensão, e MUST associar a cada linha as abas da série correspondente. O peso das torres MUST vir da aba `Torres`.

#### Scenario: Planilha com três linhas
- **WHEN** a aba `Datos` tem três linhas preenchidas
- **THEN** o sistema registra três linhas e as associa a `CR1`–`CR3`, `S1`–`S3`, `H1`–`H3`, `Risk1`–`Risk3`, `R1`–`R3` e `D1`–`D3`

#### Scenario: Extensão divergente
- **WHEN** a extensão em `R2` difere da extensão da linha 2 em `Datos`
- **THEN** o sistema grava a extensão de `R2`, guarda a de `Datos` e registra a divergência

#### Scenario: R{n} sem extensão
- **WHEN** a aba `R2` não traz a extensão da linha
- **THEN** o sistema grava a extensão de `Datos` e registra um aviso

#### Scenario: Séries sem uso
- **WHEN** a planilha tem abas `CR4` e `CR5` sem linha correspondente em `Datos`
- **THEN** o sistema não registra dados para essas abas

### Requirement: Custo e venda por grupo
O sistema MUST extrair de `RT` e de cada `R{n}` o custo e a venda por grupo de suprimentos e de serviços, os subtotais e o total.

#### Scenario: Total do projeto
- **WHEN** a planilha Engie Asa Branca `R2.v04` é extraída
- **THEN** a venda total registrada é R$ [valor omitido]
- **AND** o custo neto total registrado é de aproximadamente R$ [valor omitido]

### Requirement: Serviços por atividade
O sistema MUST extrair de cada `S{n}` as atividades com unidade, quantidade, custo unitário, custo total, venda e os índices por km e por torre.

#### Scenario: Atividade de lançamento
- **WHEN** a aba `S1` é extraída
- **THEN** a atividade `LANZAMIENTO DE CONDUCTORES` é registrada com unidade, quantidade, custo e venda

### Requirement: Histograma e desembolso
O sistema MUST extrair de `HT` e de cada `H{n}` os blocos mensais de pessoal direto, equipamentos, pessoal indireto e mão de obra por atividade, em quantidade, com o total de mão de obra de cada mês (soma do bloco de mão de obra por atividade), e de `DT` e de cada `D{n}` o desembolso mensal de custo e de venda, gravando a fração de cada mês e o total do item (o valor do mês é a fração vezes o total). O sistema MUST registrar um aviso quando um bloco do histograma não tem quantidade em nenhum mês e quando o pessoal indireto de `HT` está zerado mas a aba `Indirectos` tem cargos com quantidade.

#### Scenario: Blocos do histograma
- **WHEN** a aba `HT` é extraída
- **THEN** cada função e cada tipo de equipamento tem uma quantidade por mês, com o mês identificado pela data da planilha
- **AND** nenhuma conversão para horas é aplicada

#### Scenario: Total de pessoas da linha
- **WHEN** a aba `H1` é extraída
- **THEN** o total de mão de obra de cada mês é a soma das quantidades do bloco de mão de obra por atividade

#### Scenario: Pessoal indireto zerado
- **WHEN** o bloco de pessoal indireto de `HT` não tem quantidades e a aba `Indirectos` tem cargos com quantidade
- **THEN** o sistema registra um aviso de provável erro da planilha, sem alterar os valores extraídos

### Requirement: Cronograma e produção por atividade
O sistema MUST extrair de cada `CR{n}` as atividades com seção, grupo, unidade, quantidade, número de equipes e meses de início e de fim.

#### Scenario: Atividade com equipe
- **WHEN** a aba `CR1` da planilha Engie Asa Branca é extraída
- **THEN** a atividade `Excavaciones tipo pila` é registrada com 196 torres, início no mês 4 e fim no mês 8

#### Scenario: Atividade sem equipe
- **WHEN** uma atividade tem quantidade e nenhuma equipe alocada
- **THEN** a atividade é registrada sem meses de início e de fim

### Requirement: Financeiros
O sistema MUST extrair de `BDI` a venda do contrato, o custo total, a margem, os impostos, o BAI e o BDI, e de `K` os coeficientes de venda, a contingência e a margem-alvo por linha.

#### Scenario: Aba K deslocada
- **WHEN** o rótulo `Coeficiente venta F.D.` está em linha diferente da esperada
- **THEN** o sistema lê o valor pela posição do rótulo
- **AND** registra a diferença de posição

### Requirement: Composição das equipes
O sistema MUST extrair da aba `DesEquipos` a composição de cada equipe: mão de obra por cargo, com quantidade e custos diários, e equipamentos e ferramentas, com quantidade e custos diários de aluguel, combustível e manutenção. As pessoas de uma equipe são a soma das quantidades de mão de obra; o total de pessoas da linha vem do histograma `H{n}`.

#### Scenario: Equipe de conferência de perfil
- **WHEN** a aba `DesEquipos` da planilha Engie Asa Branca é extraída
- **THEN** a equipe 1 é registrada com 5 pessoas em 3 cargos e os seus equipamentos

#### Scenario: Aba volumosa
- **WHEN** a aba `DesEquipos` tem mais de 7.000 linhas
- **THEN** a extração é feita por fluxo, sem carregar a aba inteira em memória

### Requirement: Riscos por linha
O sistema MUST extrair de cada `Risk{n}` os riscos da linha n, por categoria, com a situação na proposta, os riscos perceptíveis, a consideração, o impacto sobre o custo total, a classe, a ponderação, o impacto ponderado e o extra custo, além do custo base e dos totais de impacto ponderado e de extra custo.

#### Scenario: Risco de caminhos de acesso
- **WHEN** a aba `Risk1` da planilha Engie Asa Branca é extraída
- **THEN** o risco "Caminos de acceso" é registrado na categoria SERVICIOS com classe Alto, ponderação 0,75 e o extra custo, com a célula de origem de cada valor

### Requirement: Dados técnicos
O sistema MUST extrair os dados técnicos por linha das abas de engenharia: cabos condutores, cabos para-raios e OPGW, torres, cadeias e isoladores, solos, fundações, acessos, limpeza de faixa e travessias.

#### Scenario: Nome de aba com grafia diferente
- **WHEN** a planilha traz a aba `Conductores` e a lista oficial traz `Condutores`
- **THEN** o sistema reconhece a aba pelo apelido configurado

### Requirement: Carga inicial a partir da base existente
O sistema MUST permitir uma carga inicial única dos blocos `ofertas`, `linhas`, `histogramas`, `producao` e `solos` de `BASE/base.json`, MUST marcar cada registro carregado com essa origem e MUST ignorar o bloco `fin`.

#### Scenario: Carga de 78 ofertas
- **WHEN** a carga inicial é executada com o `base.json` de 10/11/2026
- **THEN** 78 ofertas são gravadas com origem `base.json` e o arquivo de planilha informado na base

#### Scenario: Oferta com erro de cálculo
- **WHEN** a base marca uma oferta como planilha com erro de cálculo
- **THEN** a oferta é carregada com essa marcação

#### Scenario: Planilha extraída depois
- **WHEN** a planilha vigente de uma oferta carregada é extraída
- **THEN** os dados da extração substituem os da carga inicial
- **AND** o registro deixa de depender do `base.json`

### Requirement: Rastreabilidade
O sistema MUST gravar, para cada valor extraído, o arquivo, a aba e a célula de origem.

#### Scenario: Consulta da origem
- **WHEN** o usuário consulta a origem de um indicador
- **THEN** o sistema informa arquivo, aba e célula

### Requirement: Erros e inconsistências
O sistema MUST registrar como erro as células com `#REF!`, `#N/A` ou outro erro de fórmula, e MUST NOT gravá-las como zero.

#### Scenario: Erro de fórmula
- **WHEN** uma célula mapeada contém `#REF!`
- **THEN** o valor é gravado como indisponível, com o tipo do erro

#### Scenario: Identificação divergente
- **WHEN** o cliente em `Info&Cond` difere do cliente da pasta da oportunidade
- **THEN** o sistema registra um alerta e mantém a identificação da pasta

### Requirement: Conferência da extração
O sistema MUST apresentar, depois de extrair a planilha vigente, um resumo de conferência com as linhas encontradas, as abas lidas, os erros de fórmula, as divergências de identificação e de extensão, os riscos lidos e os avisos da extração.

#### Scenario: Planilha com erros de fórmula
- **WHEN** a extração encontra células com erro
- **THEN** o resumo mostra a quantidade e as abas afetadas

### Requirement: Condições e responsabilidades
O sistema MUST extrair da aba Info&Cond a matriz de condições da oferta: para cada item, o grupo (engenharia, suprimentos, construção, meio ambiente, servidões, impostos), o responsável (cliente ou contratada), se o cliente aceita faturamento direto e o risco de câmbio, cada valor com a célula de origem, lidos por rótulo.

#### Scenario: Estruturas fornecidas pelo cliente
- **WHEN** a linha "Estructura metálica" do grupo SUMINISTROS tem responsável `CLIENTE`
- **THEN** a extração registra o item no grupo de suprimentos com responsável cliente e a célula de origem

#### Scenario: Matriz ausente
- **WHEN** a aba Info&Cond não tem o rótulo `RESPONSABLE`
- **THEN** a extração registra a ausência da matriz como inconsistência e as demais abas seguem extraídas
