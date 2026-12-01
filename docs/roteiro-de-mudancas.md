# Roteiro de mudanças (OpenSpec)

Ordem sugerida de implementação. Cada mudança está em `openspec/changes/<id>/`.

| # | Mudança | Capacidades | Requisitos | Tarefas |
|---|---|---|---|---|
| 1 | `add-foundation-and-inventory` | `opportunity-inventory`, `app-shell` | 10 | 20 |
| 2 | `add-cost-workbook-extraction` | `cost-workbook-extraction` | 13 | 22 |
| 3 | `add-offer-control-import` | `offer-control` | 4 | 9 |
| 4 | `add-document-ingestion` | `document-ingestion`, `knowledge-search`, `model-gateway` | 14 | 22 |
| 5 | `add-rfp-analysis` | `rfp-analysis` | 2 | 4 |
| 6 | `add-project-page` | `project-page`, `climate-history` | 9 | 10 |
| 7 | `add-proposal-dashboard` | `proposal-dashboard` | 8 | 9 |
| 8 | `add-proposal-assembly` | `proposal-assembly`, `opportunity-forms` | 12 | 19 |
| 9 | `add-supplier-quote-ranking` | `supplier-quotes` | 7 | 10 |

Em 28/11/2026 a análise do RFP saiu de `add-document-ingestion` para `add-rfp-analysis`, e o código das mudanças 1 a 3 passou para o inglês e para clean architecture (`refactor-english-clean-architecture`, arquivada).

Mudanças 1 a 7 arquivadas. A `add-proposal-dashboard` foi arquivada em 01/12/2026 com a tarefa 4.2 da equipe em aberto (validar o dashboard com um orçamentista); os valores de controle das três planilhas-piloto conferem. A `add-project-page` foi arquivada em 01/12/2026 com a tarefa 3.1 da equipe em aberto (revisar a página das três oportunidades-piloto com um orçamentista); trouxe também a leitura da matriz de condições da Info&Cond na extração (mapa 2.1.0). A `add-rfp-analysis` foi arquivada em 30/11/2026, conferida no Lote 02 e na ENGIE (1.524 exigências e 183 riscos com a seleção padrão, 1,66 milhão de tokens de entrada por geração). A `add-document-ingestion` foi arquivada em 30/11/2026 com duas tarefas da equipe em aberto: 5.1 (validar as respostas esperadas em `backend/eval/questions.json`) e 5.2 (rodar `npm run compare-providers -w backend` nos provedores escolhidos e registrar acerto e citação). As 1.400 análises das oportunidades-piloto geraram 35.122 trechos com vetor; os originais conferem com o inventário.
