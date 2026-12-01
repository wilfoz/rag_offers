# Proposal

## Why

Os orçamentistas precisam comparar rapidamente custo e venda por km, por torre e por tonelada, os KPIs das atividades e o histograma mensal. Esses números existem na planilha de custo, mas em abas diferentes.

## What Changes

- Dashboard-resumo por proposta, com os indicadores obrigatórios definidos pelo solicitante.
- Visão de custo e de venda, por linha e total.
- Histograma mensal de homem-hora e máquina-hora.
- Origem de cada indicador.
- Link para o dashboard na página do projeto.

## Capabilities

### New Capabilities

- `proposal-dashboard`: Dashboard-resumo da proposta.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-foundation-and-inventory` (estrutura da aplicação e painel de origem), de `add-cost-workbook-extraction` e de `add-project-page` (link na página do projeto).
- Novas telas no frontend Angular, conforme o protótipo; gráficos de barras simples, sem biblioteca definida.
