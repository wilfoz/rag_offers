# Proposal

## Why

Em 03/12/2026 o orçamentista pediu, na página Oportunidades, uma indicação visual para acompanhar o avanço das análises. Hoje a coluna Análise mostra só a situação ("Em análise") e o total "a analisar", e a página não se atualiza sozinha durante a análise. Além disso, "Em análise" conta só a tarefa em execução: como o trabalhador analisa um arquivo por vez, a situação alterna entre "Em análise" e "Com alterações" enquanto a fila anda.

## What Changes

- **Fila por oportunidade:** a lista de oportunidades passa a informar quantos arquivos estão na fila de análise (tarefas pendentes ou em execução). A situação "Em análise" vale enquanto houver arquivo na fila.
- **Andamento na lista:** na coluna Análise, uma barra com os arquivos analisados sobre os analisáveis (fora os que ficam fora da análise e os só na nuvem) e o texto "X de Y analisados · Z na fila".
- **Resumo no topo da lista:** enquanto houver análise na fila, um quadro "Análise em andamento" com a barra do conjunto, as oportunidades em análise e os arquivos na fila.
- **Atualização automática:** a página se atualiza a cada poucos segundos enquanto houver análise ou inventário em andamento, e para quando a fila esvazia.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `opportunity-inventory`: a lista de oportunidades mostra o andamento da análise.

## Impact

- **Backend:** consulta da lista de oportunidades (`queued`), regra da situação da análise.
- **Frontend:** página Oportunidades (coluna Análise, resumo, atualização automática), tipos da API.
- **Relação com `add-on-demand-analysis` (passo 2 do plano):** esta mudança já traz a contagem da fila com tarefas pendentes e a atualização automática, previstas lá; o passo 2 fica com o pedido de análise.
