# Roteiro de mudanças (OpenSpec)

Ordem sugerida de implementação. Cada mudança está em `openspec/changes/<id>/`.

| # | Mudança | Capacidades | Requisitos | Tarefas |
|---|---|---|---|---|
| 1 | `add-foundation-and-inventory` | `opportunity-inventory`, `app-shell` | 10 | 20 |
| 2 | `add-cost-workbook-extraction` | `cost-workbook-extraction` | 13 | 22 |
| 3 | `add-offer-control-import` | `offer-control` | 4 | 9 |
| 4 | `add-document-ingestion` | `document-ingestion`, `knowledge-search`, `model-gateway` | 16 | 25 |
| 5 | `add-project-page` | `project-page`, `climate-history` | 9 | 10 |
| 6 | `add-proposal-dashboard` | `proposal-dashboard` | 8 | 9 |
| 7 | `add-proposal-assembly` | `proposal-assembly`, `opportunity-forms` | 12 | 19 |
| 8 | `add-supplier-quote-ranking` | `supplier-quotes` | 7 | 10 |

Em 28/11/2026 a análise do RFP saiu de `add-document-ingestion` para `add-rfp-analysis`, e o código das mudanças 1 a 3 passou para o inglês e para clean architecture (`refactor-english-clean-architecture`, arquivada).
