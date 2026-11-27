# Proposal

## Why

As cotações de fornecedores chegam em PDF, em formatos diferentes, e são comparadas manualmente. O workflow (passo 10) pede que o agente analise as cotações e apresente o ranking das mais baratas por fornecedor e por material.

## What Changes

- Extração de itens, preços, impostos e frete das cotações em PDF.
- Normalização de materiais e unidades para comparação.
- Ranking por material e total por fornecedor.
- Destaque de itens não cotados e de condições diferentes.

## Capabilities

### New Capabilities

- `supplier-quotes`: Extração e comparação de cotações de fornecedores.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-foundation-and-inventory` (estrutura da aplicação e painel de origem), de `add-document-ingestion` (camada de modelos) e de `add-project-page` (bloco na página do projeto).
- Novo bloco na página do projeto.
