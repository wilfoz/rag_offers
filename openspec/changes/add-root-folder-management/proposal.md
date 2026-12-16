# Proposal

## Why

Em 02/12/2026 o orçamentista pediu que o formulário de pastas liste as pastas registradas, permita incluir uma nova e excluir as que não servem mais. Hoje o formulário abre direto no navegador de pastas, as pastas registradas só aparecem na página e não há como tirar uma pasta do sistema.

Apagar o registro de uma pasta apagaria em cascata tudo o que o sistema gerou para ela: oportunidades, análises e trechos com vetor (1.844 análises e 35.122 trechos só em `BRA-2026`), extrações da planilha, página do projeto, análise do RFP, montagens e fichas. Refazer custa tempo e chamadas aos modelos. O orçamentista decidiu: "Remover" desativa e guarda os dados; "Apagar dados" é uma ação separada, confirmada pelo nome da pasta.

## What Changes

- O formulário passa a se chamar "Pastas de propostas" e abre na lista das pastas registradas (caminho, oportunidades, último inventário), com "Adicionar pasta", que leva ao navegador de pastas, e "Remover" em cada pasta.
- **Remover** desativa a pasta raiz: ela e as oportunidades dela saem das listas e das páginas, o inventário deixa de rodar e as análises pendentes dos arquivos dela são canceladas. Os dados ficam guardados. Os arquivos originais nunca são tocados.
- As pastas removidas aparecem numa seção própria, com **Reativar** e **Apagar dados**. Registrar de novo a mesma pasta, pelo navegador ou por "Reativar", reativa a pasta raiz e faz um inventário incremental: o que não mudou não é reanalisado.
- **Apagar dados** só vale para pasta removida e exige digitar o nome da pasta; apaga o registro e todos os dados gerados para ela.
- A recusa de pastas aninhadas considera só as pastas ativas; reativar uma pasta que se sobrepõe a uma ativa é recusado.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `opportunity-inventory`: o formulário lista as pastas registradas; nova remoção de pasta raiz, com reativação e apagamento dos dados.

## Impact

- Banco: coluna `root_folder.removed_at` (migração nova).
- Backend: regra de domínio da remoção e do apagamento; casos de uso de remover, reativar (no registro) e apagar; o inventário recusa pasta removida; rotas `DELETE /api/root-folders/:id` e `POST /api/root-folders/:id/purge`; a lista de pastas devolve as removidas com a data.
- Frontend: diálogo "Pastas de propostas" e botão da página Oportunidades.
- Depende de `add-native-folder-browse` (arquivada em 16/12/2026), que trouxe a navegação pelas pastas do computador e substituiu `add-parent-browse-location`.
