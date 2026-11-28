# Proposal

## Why

A situação e o resultado de cada oferta estão na planilha FI.BRA.GER-06.01B (Controle de Ofertas), que tem uma linha por revisão entregue. Sem essa informação o sistema não sabe quais propostas foram contratadas nem qual revisão é a vigente.

## What Changes

- Importação da aba `PROGRAMACIÓN` do Controle de Ofertas.
- Ligação de cada registro à oportunidade do inventário pelo ano e pelo código.
- Situação vigente e resultado (ganha, perdida, encerrada, em andamento) por oportunidade.
- Ligação dos lotes dos estudos de leilão pelo texto do projeto (leilão e lote) e pelo cliente.

## Capabilities

### New Capabilities

- `offer-control`: Importação do Controle de Ofertas e situação das oportunidades.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-foundation-and-inventory`.
- Usado pela página do projeto, pelo dashboard e pela consulta a propostas passadas.
