## Purpose

Ler os documentos das oportunidades, classificá-los por tipo, remessa e revisão e gravar o conteúdo na base, sem duplicidade e com a origem preservada.

## ADDED Requirements

### Requirement: Formatos suportados
O sistema MUST extrair o conteúdo de arquivos PDF, DOCX, XLSX e XLSM, MUST abrir arquivos ZIP e tratar o seu conteúdo, e MUST extrair de arquivos KMZ o traçado e a extensão.

#### Scenario: PDF digitalizado
- **WHEN** um PDF não tem texto extraível
- **THEN** o sistema aplica reconhecimento de texto ou registra o arquivo como sem texto

#### Scenario: ZIP com anexos
- **WHEN** uma remessa traz `Minuta de Contrato.zip`
- **THEN** os arquivos internos são tratados como documentos da mesma remessa

### Requirement: Classificação
O sistema MUST classificar cada documento como cliente, engenharia, fornecedor, ANEEL, proposta, custo, contrato ou gestão interna, usando a seção da pasta e o conteúdo.

#### Scenario: Termo de Referência
- **WHEN** o arquivo está em `1 - Documentos do Cliente` e o título contém `Termo de Referência`
- **THEN** o documento é classificado como cliente, subtipo termo de referência

### Requirement: Remessa e revisão
O sistema MUST registrar a remessa e a revisão de cada documento e MUST tratar por padrão a revisão mais recente como vigente.

#### Scenario: Duas revisões da Proposta Técnica
- **WHEN** existem `PT-R0` e `PT-R2` da mesma oportunidade
- **THEN** `PT-R2` é a vigente e `PT-R0` permanece consultável como revisão anterior

### Requirement: Eliminação de duplicidade
O sistema MUST tratar arquivos idênticos nas seções `Documentos da Proposta` e `Proposta Entregue` como um único documento e MUST considerar `Proposta Entregue` a fonte oficial.

#### Scenario: Mesmo PDF nas duas seções
- **WHEN** o mesmo arquivo existe nas duas seções
- **THEN** o conteúdo é gravado uma vez e marcado como entregue

### Requirement: Matriz de exigências e de riscos
O sistema MUST gerar, a partir dos documentos do cliente de uma oportunidade, uma matriz de exigências técnicas, comerciais, contratuais e de SMS, e uma lista de riscos, cada item com a fonte.

#### Scenario: Exigência com fonte
- **WHEN** a matriz é gerada
- **THEN** cada exigência indica o documento e a seção ou cláusula de origem

### Requirement: Comparação entre remessas
O sistema MUST comparar duas remessas de documentos do cliente e listar os documentos novos, removidos e alterados.

#### Scenario: Nova revisão do Termo de Referência
- **WHEN** a segunda remessa traz nova revisão de um documento
- **THEN** o sistema lista os trechos alterados
