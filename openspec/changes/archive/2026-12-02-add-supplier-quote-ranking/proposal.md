# Proposal

## Why

As cotações de fornecedores e subcontratados chegam em PDF, em formatos diferentes, e são comparadas manualmente (a equipe monta uma planilha de equalização). O workflow (passo 10) pede que o agente analise as cotações e apresente o ranking das mais baratas por fornecedor e por item.

Decisões do orçamentista (01/12/2026): as pastas `3 - Cotações` das pilotos estão vazias; as amostras vêm de `004-2026/8 - Cotações e Contratos` (copiada para a cópia local), que tem cotações de serviços por categoria (sondagem, engenharia, topografia, fundações), de fornecimento de materiais e a equalização feita pela equipe; o ranking cobre materiais e serviços.

## What Changes

- Localização das cotações recebidas (`3 - Cotações/3.2 - Recebido` ou `Cotações e Contratos/…/Recebido` e `Fornecimentos`), agrupadas por categoria (pasta) e fornecedor, com a revisão vigente de cada fornecedor.
- Extração de itens, preços, impostos e frete das cotações em PDF.
- Normalização de itens (materiais e serviços) e unidades para comparação.
- Ranking por item e total por fornecedor, dentro de cada categoria.
- Destaque de itens não cotados e de condições diferentes.

## Capabilities

### New Capabilities

- `supplier-quotes`: Extração e comparação de cotações de fornecedores.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-foundation-and-inventory` (estrutura da aplicação e painel de origem), de `add-document-ingestion` (camada de modelos) e de `add-project-page` (bloco na página do projeto).
- Novo bloco na página do projeto.
