# Proposal

## Why

As fichas FI.ELN.GEN-06.06 (A: avaliação de oportunidade; B: análise de riscos e apresentação da oferta; C: análise de riscos e negociação do contrato) são preenchidas à mão a cada oportunidade, com dados que já estão na base. O workflow (passo 6) pede que o agente as preencha, em espanhol, deixando claros os campos sem fonte.

Separada de `add-proposal-assembly` em 01/12/2026, por decisão do orçamentista, para manter as mudanças menores.

## What Changes

- Templates das fichas A, B e C em branco, copiados das pastas das oportunidades-piloto para `templates/`.
- Preenchimento das fichas com os dados da base, no idioma do formulário, gravadas como novos arquivos na pasta de destino.
- Campos de julgamento da equipe em branco e listados para preenchimento manual.
- Riscos propostos a partir da análise do RFP e das abas `Risk{n}`, cada um com a fonte.
- Tela Fichas conforme o protótipo complementar.

## Capabilities

### New Capabilities

- `opportunity-forms`: Preenchimento das fichas FI.ELN.GEN-06.06.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-rfp-analysis` (riscos do RFP), de `add-cost-workbook-extraction` (`Risk{n}`) e de `add-proposal-assembly` (pasta de destino e gravação sem sobrescrever).
- Gera arquivos na pasta de destino escolhida pelo usuário; nunca altera os originais.
