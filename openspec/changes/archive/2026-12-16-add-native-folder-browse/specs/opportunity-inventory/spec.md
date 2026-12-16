## MODIFIED Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura. O usuário MUST escolher a pasta navegando pelas pastas reais do computador, a partir das unidades (ou dos locais configurados), sem digitar o caminho, e a navegação MUST NOT sair desses locais. Os atalhos de pasta do Google Drive MUST aparecer como pastas que abrem o destino. O formulário MUST mostrar o caminho real da pasta. O sistema MUST NOT registrar uma pasta que contém uma pasta raiz já registrada ou que está dentro de uma, nem pasta que contém a pasta de destino ou a de templates.

#### Scenario: Pasta válida
- **WHEN** o usuário navega até uma pasta e a registra
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** a pasta escolhida deixa de existir ou não pode ser lida antes do registro
- **THEN** o sistema recusa o registro e informa o motivo

#### Scenario: Navegação pelas pastas
- **WHEN** o usuário abre a navegação
- **THEN** o sistema mostra as unidades do computador (por exemplo `C:\` e `G:\`), permite entrar numa pasta, voltar pela trilha de navegação e atualizar a lista
- **AND** o campo "Pasta a registrar" mostra o caminho real, por exemplo `G:\Meu Drive\BASE`

#### Scenario: Atalho de pasta do Google Drive
- **WHEN** a pasta aberta é `G:\Meu Drive` e contém o atalho `BRA-2026.lnk`, cujo destino é `G:\.shortcut-targets-by-id\1ChV…\BRA-2026`
- **THEN** a lista mostra `BRA-2026` marcada como atalho do Drive, e abri-la leva a `G:\.shortcut-targets-by-id\1ChV…\BRA-2026`

#### Scenario: Pasta já registrada
- **WHEN** a lista mostra uma pasta que já é pasta raiz registrada, mesmo escrita com outra caixa
- **THEN** a pasta aparece marcada como registrada
- **AND** registrá-la de novo só inicia um novo inventário

#### Scenario: Caminho fora da raiz de navegação
- **WHEN** a listagem é pedida para um caminho fora das unidades ou locais configurados, ou com `..`
- **THEN** o sistema recusa a listagem e não mostra pastas fora deles

#### Scenario: Pasta que contém uma pasta registrada
- **WHEN** o usuário tenta registrar `G:\Propostas` e `G:\Propostas\BRA-2026` já está registrada
- **THEN** o sistema recusa o registro, informa a pasta registrada que está dentro dela e não inicia inventário

#### Scenario: Pasta dentro de uma pasta registrada
- **WHEN** o usuário tenta registrar `G:\Propostas\BRA-2026\004-2026` e `G:\Propostas\BRA-2026` já está registrada
- **THEN** o sistema recusa o registro e informa a pasta registrada que a contém

#### Scenario: Pasta que contém a pasta de destino
- **WHEN** o usuário tenta registrar `C:\` e a pasta de destino dos arquivos gerados está dentro dela
- **THEN** o sistema recusa o registro e informa o motivo
