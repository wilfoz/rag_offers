## Purpose

Preencher as fichas FI.ELN.GEN-06.06 A, B e C de uma oportunidade com os dados da base, deixando claros os campos sem fonte.

## ADDED Requirements

### Requirement: Preenchimento das fichas
O sistema MUST preencher as fichas de avaliação de oportunidade e de análise de riscos com os dados da base, no idioma do formulário, e MUST gravá-las como novos arquivos.

#### Scenario: Ficha de avaliação de oportunidade
- **WHEN** o usuário pede a ficha 06.06A de uma oportunidade
- **THEN** o sistema gera a ficha com cliente, projeto, escopo e valores estimados

#### Scenario: Campo de avaliação subjetiva
- **WHEN** um campo depende de julgamento da equipe
- **THEN** o campo é deixado em branco e listado para preenchimento manual

### Requirement: Riscos a partir da análise
O sistema MUST propor os riscos da ficha a partir da matriz de riscos do RFP e das abas `Risk{n}` da planilha de custo, cada um com a fonte.

#### Scenario: Risco contratual
- **WHEN** a minuta de contrato prevê multa por atraso
- **THEN** o risco é proposto na ficha com a cláusula de origem
