# Proposal

## Why

Montar a Proposta Técnica e a Comercial a partir dos templates é trabalho manual e repetitivo, e a cada remessa de documentos é preciso revisar o que mudou. O workflow (passos 5 a 8) pede que o agente monte a proposta, registre as pendências e a revise quando chegarem novas informações. As fichas FI.ELN.GEN-06.06 também devem ser preenchidas pelo agente.

## What Changes

- Verificação de proposta existente; quando existe, o sistema apenas analisa e gera página e dashboard.
- Montagem da Proposta Técnica e da Comercial a partir do template indicado pelo usuário.
- Planilha de preços e cronograma no modelo do cliente de cada RFP; histograma a partir das abas `H1` a `H5`.
- Arquivos gerados gravados na pasta de destino escolhida pelo usuário.
- Registro do que foi preenchido, com a fonte, e das pendências.
- Revisão da proposta com arquivos complementares, gerando nova revisão.
- Preenchimento das fichas FI.ELN.GEN-06.06 A, B e C.

## Capabilities

### New Capabilities

- `proposal-assembly`: Montagem e revisão da proposta a partir de template.
- `opportunity-forms`: Preenchimento das fichas FI.ELN.GEN-06.06.

### Modified Capabilities

Nenhuma.

## Impact

- Depende das mudanças 1 a 6: quando a proposta já existe, gera a página do projeto (mudança 5) e o dashboard (mudança 6).
- Gera arquivos na pasta de destino escolhida pelo usuário; nunca altera nem sobrescreve arquivos existentes.
- Requer o mapa de campos dos templates (`docs/mapeamento-templates-e-controle.md`).
