## MODIFIED Requirements

### Requirement: Seções da página
O sistema MUST apresentar, por oportunidade, as seções: preparação da proposta, informações gerais, engenharia, escopo dos serviços, condições comerciais e contratuais, histórico climático, situação da proposta, documentos da proposta e documentos-fonte.

#### Scenario: Oportunidade analisada
- **WHEN** o usuário seleciona uma oportunidade já analisada
- **THEN** a página é carregada com todas as seções

#### Scenario: Oportunidade não analisada
- **WHEN** o usuário seleciona uma oportunidade sem nenhum documento anexado analisado
- **THEN** o sistema informa a situação e orienta a indicar a planilha da proposta e a anexar os documentos, sem oferecer a análise da oportunidade inteira

### Requirement: Documentos-fonte
O sistema MUST listar os documentos da oportunidade com seção, remessa ou revisão, situação da análise e indicação de anexado à proposta.

#### Scenario: Arquivo fora da análise
- **WHEN** a oportunidade tem um arquivo DWG
- **THEN** ele aparece na lista com a situação `Fora da análise`

#### Scenario: Arquivo não anexado
- **WHEN** a oportunidade tem um arquivo inventariado que não foi anexado à proposta
- **THEN** ele aparece na lista como não anexado e sem análise pendente
