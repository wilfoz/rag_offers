# Proposal

## Why

A planilha `Calculo LT` é a fonte dos indicadores do dashboard e dos dados técnicos da proposta, mas tem de 39 a 46 MB, mais de 120 abas e macros, e não pode ser consultada como texto. O mapeamento em `docs/mapeamento-calculo-lt.md` mostrou que as três planilhas-piloto seguem o mesmo modelo.

## What Changes

- Leitura estruturada das abas oficiais e das abas de resumo (`RT`, `R{n}`, `S{n}`, `HT`, `DT`, `BDI`, `K`).
- Dados por linha (LT ou trecho) e totais, com custo e venda.
- Localização por rótulo, com registro da aba e da célula de origem.
- Registro de erros de fórmula e de inconsistências, sem convertê-los em zero.
- Resumo de conferência da extração na tela Planilha vigente.
- Revisão do mapa com o orçamentista (28/11/2026): extensão oficial de `R{n}`, riscos de `Risk{n}`, total de mão de obra de `H{n}` e avisos de inconsistência do histograma.
- Carga inicial, feita uma única vez, a partir de `BASE/base.json`; depois a base é descartada.

## Capabilities

### New Capabilities

- `cost-workbook-extraction`: Extração dos dados da planilha de custo `Calculo LT` para a base de dados.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-foundation-and-inventory` (arquivo vigente, tela Planilha vigente e painel de origem).
- Alimenta `add-project-page`, `add-proposal-dashboard` e `add-proposal-assembly`.
- Novas tabelas de linhas, grupos de custo, atividades, histograma, desembolso e financeiros.
