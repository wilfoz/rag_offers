## MODIFIED Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura. O formulário "Pastas de propostas" MUST listar as pastas raiz registradas e MUST oferecer a inclusão de uma pasta nova. O usuário MUST escolher a pasta nova navegando pelas pastas reais do computador, a partir das unidades (ou dos locais configurados), sem digitar o caminho, e a navegação MUST NOT sair desses locais. Os atalhos de pasta do Google Drive MUST aparecer como pastas que abrem o destino. O formulário MUST mostrar o caminho real da pasta. O sistema MUST NOT registrar uma pasta que contém uma pasta raiz ativa ou que está dentro de uma, nem pasta que contém a pasta de destino ou a de templates.

#### Scenario: Pasta válida
- **WHEN** o usuário navega até uma pasta e a registra
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** a pasta escolhida deixa de existir ou não pode ser lida antes do registro
- **THEN** o sistema recusa o registro e informa o motivo

#### Scenario: Lista das pastas registradas
- **WHEN** o usuário abre o formulário "Pastas de propostas"
- **THEN** o formulário lista as pastas raiz ativas, com caminho, número de oportunidades e último inventário, e as removidas numa seção própria
- **AND** oferece "Adicionar pasta" e, em cada pasta ativa, "Remover"

#### Scenario: Navegação pelas pastas
- **WHEN** o usuário escolhe "Adicionar pasta"
- **THEN** o sistema mostra as unidades do computador (por exemplo `C:\` e `G:\`), permite entrar numa pasta, voltar pela trilha de navegação, atualizar a lista e voltar à lista das pastas registradas
- **AND** o campo "Pasta a registrar" mostra o caminho real, por exemplo `G:\Meu Drive\BASE`

#### Scenario: Atalho de pasta do Google Drive
- **WHEN** a pasta aberta é `G:\Meu Drive` e contém o atalho `BRA-2026.lnk`, cujo destino é `G:\.shortcut-targets-by-id\1ChV…\BRA-2026`
- **THEN** a lista mostra `BRA-2026` marcada como atalho do Drive, e abri-la leva a `G:\.shortcut-targets-by-id\1ChV…\BRA-2026`

#### Scenario: Pasta já registrada
- **WHEN** a lista mostra uma pasta que já é pasta raiz ativa, mesmo escrita com outra caixa
- **THEN** a pasta aparece marcada como registrada
- **AND** registrá-la de novo só inicia um novo inventário

#### Scenario: Pasta removida na navegação
- **WHEN** a lista mostra uma pasta que é pasta raiz removida
- **THEN** a pasta aparece marcada como removida
- **AND** registrá-la reativa a pasta raiz

#### Scenario: Caminho fora da raiz de navegação
- **WHEN** a listagem é pedida para um caminho fora das unidades ou locais configurados, ou com `..`
- **THEN** o sistema recusa a listagem e não mostra pastas fora deles

#### Scenario: Pasta que contém uma pasta registrada
- **WHEN** o usuário tenta registrar `G:\Propostas` e `G:\Propostas\BRA-2026` é pasta raiz ativa
- **THEN** o sistema recusa o registro, informa a pasta registrada que está dentro dela e não inicia inventário

#### Scenario: Pasta dentro de uma pasta registrada
- **WHEN** o usuário tenta registrar `G:\Propostas\BRA-2026\004-2026` e `G:\Propostas\BRA-2026` é pasta raiz ativa
- **THEN** o sistema recusa o registro e informa a pasta registrada que a contém

#### Scenario: Pasta que contém a pasta de destino
- **WHEN** o usuário tenta registrar `C:\` e a pasta de destino dos arquivos gerados está dentro dela
- **THEN** o sistema recusa o registro e informa o motivo

## ADDED Requirements

### Requirement: Remoção de pasta raiz
O sistema MUST permitir remover uma pasta raiz sem apagar os dados gerados para ela, e reativá-la ao registrar de novo a mesma pasta. O sistema MUST permitir apagar os dados de uma pasta removida só depois que o usuário digitar o nome dela. Os arquivos originais MUST NOT ser alterados, movidos ou apagados.

#### Scenario: Remover
- **WHEN** o usuário remove a pasta raiz `BRA-2026` e confirma
- **THEN** `BRA-2026` passa para as pastas removidas, as oportunidades dela saem da lista de oportunidades e as análises pendentes dos arquivos dela são canceladas
- **AND** as análises, trechos e extrações já feitos continuam guardados

#### Scenario: Pasta removida não é inventariada
- **WHEN** um inventário é pedido para uma pasta removida
- **THEN** o sistema recusa e informa que a pasta foi removida

#### Scenario: Reativar
- **WHEN** o usuário reativa `BRA-2026`, pelo botão "Reativar" ou registrando de novo a mesma pasta
- **THEN** a pasta volta às pastas registradas, o inventário roda e as oportunidades encontradas voltam
- **AND** os arquivos que não mudaram não são reanalisados

#### Scenario: Reativar sobreposta a uma pasta ativa
- **WHEN** o usuário reativa `G:\Propostas\BRA-2026` e `G:\Propostas` foi registrada como pasta ativa depois da remoção
- **THEN** o sistema recusa a reativação e informa a pasta ativa que a contém

#### Scenario: Apagar dados
- **WHEN** o usuário escolhe "Apagar dados" na pasta removida `BRA-2026` e digita `BRA-2026`
- **THEN** o sistema apaga o registro da pasta e todos os dados gerados para ela, e a pasta some do formulário
- **AND** os arquivos originais e os arquivos gerados na pasta de destino continuam onde estão

#### Scenario: Apagar dados sem a confirmação
- **WHEN** o nome digitado não é o da pasta, ou a pasta ainda está ativa
- **THEN** o sistema recusa e não apaga nada
