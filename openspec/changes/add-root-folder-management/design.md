# Design

## Remover é desativar

`root_folder` ganha `removed_at`. Remover, numa transação:

1. marca `root_folder.removed_at`;
2. marca `opportunity.removed_at` das oportunidades ativas da pasta, o que já as esconde em todas as telas e consultas (todas filtram `opportunity.removed_at IS NULL`);
3. cancela as tarefas pendentes de inventário da pasta e de análise dos arquivos dela (`cancelPending`). Tarefas em execução terminam normalmente.

Arquivos, documentos, trechos, extrações e demais dados não mudam.

Reativar é registrar de novo: quando o caminho (do contêiner ou no computador, como em `add-parent-browse-location`) é o de uma pasta removida, o registro limpa `root_folder.removed_at` e põe um inventário na fila. O inventário já limpa `opportunity.removed_at` das pastas que encontra e compara cada arquivo com o registro anterior, então só o que mudou é reanalisado. Oportunidades que já estavam removidas antes (pasta apagada do disco) continuam removidas se a pasta não existir.

A pasta removida não entra na recusa de pastas aninhadas, para não impedir o registro de uma pasta vizinha ou mãe. Por isso a reativação verifica a sobreposição com as pastas ativas e é recusada se houver.

O inventário de uma pasta removida é recusado ("Verificar alterações" e tarefas que chegarem depois). A importação do Controle de Ofertas só aceita arquivos de pastas ativas.

## Apagar dados

Só para pasta removida (duas etapas, contra clique errado) e com o nome da pasta digitado igual ao registrado. Numa transação: cancela as tarefas pendentes da pasta, apaga as escolhas de planilha vigente das oportunidades dela (`cost_study_selection.file_id` é `ON DELETE RESTRICT`) e apaga `root_folder`, cuja exclusão desce em cascata por oportunidades, arquivos, inventários, documentos, trechos, extrações, página do projeto, RFP, montagens e fichas. Arquivos gerados na pasta de destino não são apagados.

## Rotas

- `GET /api/root-folders`: todas as pastas, com `removedAt` (null nas ativas).
- `DELETE /api/root-folders/:id`: remove (desativa); 404 se não existe; repetir não muda nada.
- `POST /api/root-folders/:id/purge` com `{ name }`: apaga os dados; 400 se a pasta está ativa ou o nome não confere.
- `POST /api/root-folders` com o caminho: registra ou reativa (`reactivated: true`).

## Tela

O diálogo tem duas vistas: a lista (ativas e removidas) e o navegador ("Adicionar pasta", com "Voltar"). Remover e Apagar dados pedem confirmação dentro da própria linha; Apagar dados só habilita o botão quando o nome digitado confere. No navegador, a pasta removida aparece marcada como "Removida", e registrá-la reativa.

## Riscos

- Inventário em execução no momento da remoção pode limpar `opportunity.removed_at` ao terminar. O inventário confere, antes de gravar, se a pasta foi removida e, se foi, não grava.
