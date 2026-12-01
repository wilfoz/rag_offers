# Proposal

## Why

O workflow (passo 4) pede uma página exclusiva por proposta que reúna as informações da linha, da engenharia, do escopo e do clima, hoje espalhadas entre a planilha de custo e dezenas de documentos.

## What Changes

- Página por oportunidade com as seções definidas no levantamento de requisitos.
- Indicação da fonte de cada informação e lista de pendências.
- Histórico de chuva e vento da região da linha, obtido da API Open-Meteo.

## Capabilities

### New Capabilities

- `project-page`: Página exclusiva da oportunidade.
- `climate-history`: Histórico de chuva e vento da região da linha.

### Modified Capabilities

- `cost-workbook-extraction`: passa a ler a matriz de condições da aba Info&Cond (responsável por item, faturamento direto e risco de câmbio), usada no escopo dos serviços.

## Impact

- Depende das mudanças 1 a 4.
- O link para o dashboard é feito em `add-proposal-dashboard`, que vem depois.
- Novas telas no frontend Angular criado na mudança 1.
- Acesso a API externa de clima.
- Nova tarefa da camada de modelos para preencher campos da página a partir dos documentos do cliente, com citação conferida.
