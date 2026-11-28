# app-shell Specification

## Purpose
Definir a estrutura comum da aplicação web: a navegação entre as páginas, o sistema de design e o painel de origem que mostra de onde vem cada valor apresentado.

## Requirements

### Requirement: Navegação
O sistema MUST oferecer, com uma oportunidade aberta, a navegação entre as páginas Projeto, Dashboard, Cotações e Consulta, com a página atual destacada e a identificação da oportunidade no cabeçalho.

#### Scenario: Troca de página
- **WHEN** o usuário escolhe Dashboard na navegação
- **THEN** o dashboard da mesma oportunidade é aberto e o item fica destacado

#### Scenario: Página ainda não disponível
- **WHEN** a capacidade de uma página ainda não foi implementada
- **THEN** o item aparece desabilitado

### Requirement: Lista de oportunidades
O sistema MUST apresentar a lista das oportunidades inventariadas, com código, tipo, cliente, empreendimento e situação da análise, e MUST permitir abrir uma delas.

#### Scenario: Abrir oportunidade
- **WHEN** o usuário escolhe uma oportunidade na lista
- **THEN** a página do projeto dessa oportunidade é aberta

#### Scenario: Página do projeto ainda não disponível
- **WHEN** o usuário escolhe uma oportunidade e a página do projeto ainda não foi implementada
- **THEN** a oportunidade fica identificada no cabeçalho e o item Projeto aparece desabilitado na navegação

### Requirement: Painel de origem
O sistema MUST abrir um painel lateral de origem ao clicar em qualquer valor apresentado, mostrando o tipo da origem, o título, o valor e, conforme o tipo, arquivo, local e revisão, o trecho citado, ou a fórmula com cada origem.

#### Scenario: Valor da planilha de custo
- **WHEN** o usuário clica num valor vindo da planilha de custo
- **THEN** o painel mostra o arquivo, a aba e a célula e a revisão

#### Scenario: Indicador calculado
- **WHEN** o usuário clica num indicador calculado
- **THEN** o painel mostra a fórmula e, para cada termo, o valor e a origem

#### Scenario: Valor de documento
- **WHEN** o usuário clica num valor vindo de um documento
- **THEN** o painel mostra o arquivo, a seção ou cláusula, a remessa e o trecho citado

#### Scenario: Abrir arquivo
- **WHEN** o usuário aciona Abrir arquivo no painel
- **THEN** o arquivo original é aberto somente para leitura

### Requirement: Sistema de design
A aplicação MUST usar o sistema de design Broadsheet do protótipo, tomando cores, fontes, espaçamentos e raios das variáveis de `styles.css`, e MUST NOT usar valores fixos nos componentes.

#### Scenario: Cor de destaque
- **WHEN** um componente precisa da cor de destaque
- **THEN** ele usa a variável `--color-accent` e a sua escala
