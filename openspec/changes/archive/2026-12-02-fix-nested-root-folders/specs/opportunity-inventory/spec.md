## MODIFIED Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura. O usuário MUST escolher a pasta navegando pelas pastas do servidor, a partir da pasta de propostas montada, sem digitar o caminho, e a navegação MUST NOT sair dessa pasta. O sistema MUST NOT registrar uma pasta que contém uma pasta raiz já registrada ou que está dentro de uma.

#### Scenario: Pasta válida
- **WHEN** o usuário navega até uma pasta e a registra
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** a pasta escolhida deixa de existir ou não pode ser lida antes do registro
- **THEN** o sistema recusa o registro e informa o motivo

#### Scenario: Navegação pelas pastas
- **WHEN** o usuário abre o formulário de registro
- **THEN** o sistema mostra as subpastas da pasta de propostas montada, permite entrar numa subpasta e voltar pela trilha de navegação

#### Scenario: Pasta já registrada
- **WHEN** a lista mostra uma pasta que já é pasta raiz registrada
- **THEN** a pasta aparece marcada como registrada
- **AND** registrá-la de novo só inicia um novo inventário

#### Scenario: Caminho fora da raiz de navegação
- **WHEN** a listagem é pedida para um caminho fora da pasta de propostas montada (por exemplo com `..`)
- **THEN** o sistema recusa a listagem e não mostra pastas fora dela

#### Scenario: Pasta que contém uma pasta registrada
- **WHEN** o usuário tenta registrar `/data/proposals` e `/data/proposals/BRA-2026` já está registrada
- **THEN** o sistema recusa o registro, informa a pasta registrada que está dentro dela e não inicia inventário

#### Scenario: Pasta dentro de uma pasta registrada
- **WHEN** o usuário tenta registrar `/data/proposals/BRA-2026/004-2026` e `/data/proposals/BRA-2026` já está registrada
- **THEN** o sistema recusa o registro e informa a pasta registrada que a contém
