# Proposal

## Why

A análise do RFP (matriz de exigências, riscos e comparação entre remessas) depende da ingestão dos documentos e da busca com fonte, mas é uma frente própria, com tela própria. Ela saiu de `add-document-ingestion` (decisão de 28/11/2026) para que a ingestão, a camada de modelos e a consulta sejam entregues e conferidas antes.

## What Changes

- Matriz de exigências técnicas, comerciais, contratuais e de SMS, a partir dos documentos do cliente, com a fonte de cada item.
- Lista de riscos, com responsável, limite e fonte.
- Comparação entre duas remessas de documentos do cliente: documentos novos, removidos e alterados, com os trechos alterados.
- Tela Análise do RFP do protótipo complementar.

## Capabilities

### New Capabilities

- `rfp-analysis`: Matriz de exigências e de riscos do RFP e comparação entre remessas.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-document-ingestion` (documentos, remessas, trechos e camada de modelos).
- Alimenta a montagem da proposta (questionamentos e desvios).
