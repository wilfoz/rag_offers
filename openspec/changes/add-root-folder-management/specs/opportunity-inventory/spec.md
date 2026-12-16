## MODIFIED Requirements

### Requirement: Registro de pasta raiz
O sistema MUST permitir registrar uma ou mais pastas raiz de propostas e MUST tratá-las como somente leitura. O formulário de pastas MUST listar as pastas raiz registradas, com o caminho no computador quando conhecido, e MUST oferecer a inclusão de uma pasta nova. O usuário MUST escolher a pasta nova navegando pelas pastas do servidor, a partir de um dos locais montados (a cópia local das propostas e, quando configurada, a pasta-mãe), sem digitar o caminho, e a navegação MUST NOT sair do local. O formulário e a lista de pastas registradas MUST mostrar o caminho da pasta no computador quando o caminho do local na máquina estiver configurado. O sistema MUST NOT registrar uma pasta que contém uma pasta raiz ativa ou que está dentro de uma, inclusive quando alcançada por outro local. O sistema MUST NOT criar pastas: na cópia local, o formulário MUST explicar que uma pasta fora dos locais entra por cópia para a cópia local, e MUST permitir atualizar a lista de subpastas sem fechar o formulário.

#### Scenario: Pasta válida
- **WHEN** o usuário navega até uma pasta e a registra
- **THEN** o sistema registra a pasta e inicia o inventário

#### Scenario: Pasta inexistente
- **WHEN** a pasta escolhida deixa de existir ou não pode ser lida antes do registro
- **THEN** o sistema recusa o registro e informa o motivo

#### Scenario: Lista das pastas registradas
- **WHEN** o usuário abre o formulário de pastas
- **THEN** o formulário lista as pastas raiz ativas, com caminho, número de oportunidades e último inventário, e as removidas numa seção própria
- **AND** oferece "Adicionar pasta" e, em cada pasta ativa, "Remover"

#### Scenario: Navegação pelas pastas
- **WHEN** o usuário escolhe "Adicionar pasta"
- **THEN** o sistema mostra as subpastas da cópia local, permite entrar numa subpasta, voltar pela trilha de navegação e voltar à lista das pastas registradas

#### Scenario: Pasta já registrada
- **WHEN** a lista mostra uma pasta que já é pasta raiz ativa
- **THEN** a pasta aparece marcada como registrada
- **AND** registrá-la de novo só inicia um novo inventário

#### Scenario: Caminho fora da raiz de navegação
- **WHEN** a listagem é pedida para um caminho fora do local (por exemplo com `..`) ou para um local que não existe
- **THEN** o sistema recusa a listagem e não mostra pastas fora dos locais

#### Scenario: Pasta que contém uma pasta registrada
- **WHEN** o usuário tenta registrar `/data/proposals` e `/data/proposals/BRA-2026` é pasta raiz ativa
- **THEN** o sistema recusa o registro, informa a pasta registrada que está dentro dela e não inicia inventário

#### Scenario: Pasta dentro de uma pasta registrada
- **WHEN** o usuário tenta registrar `/data/proposals/BRA-2026/004-2026` e `/data/proposals/BRA-2026` é pasta raiz ativa
- **THEN** o sistema recusa o registro e informa a pasta registrada que a contém

#### Scenario: Navegar pela pasta-mãe
- **WHEN** a pasta-mãe está configurada com caminho absoluto (por exemplo `C:\Users\fulano\Propostas`) e o usuário escolhe esse local
- **THEN** o formulário mostra as subpastas dela, e ao entrar em `BRA-2025` o campo "Pasta a registrar" mostra `C:\Users\fulano\Propostas\BRA-2025`
- **AND** registrar a pasta aberta inicia o inventário dela

#### Scenario: Pasta-mãe sem caminho absoluto
- **WHEN** `PROPOSALS_PARENT_HOST_DIR` está definido, mas ele ou `PROPOSALS_HOST_DIR` não é caminho absoluto
- **THEN** o formulário não oferece a pasta-mãe e informa que os dois caminhos precisam ser absolutos

#### Scenario: Mesma pasta pelos dois locais
- **WHEN** a pasta-mãe contém a cópia local e o usuário navega pela pasta-mãe até a pasta registrada `BRA-2026`
- **THEN** a pasta aparece marcada como registrada, e registrá-la só inicia um novo inventário da pasta raiz já registrada
- **AND** a pasta que contém a cópia local aparece como pasta que contém pasta registrada, e o registro dela é recusado

#### Scenario: Caminho no computador na lista de pastas registradas
- **WHEN** a lista mostra uma pasta raiz registrada dentro de um local com caminho na máquina configurado
- **THEN** a lista mostra o caminho no computador

#### Scenario: Como incluir uma pasta fora dos locais
- **WHEN** o formulário mostra a cópia local
- **THEN** o formulário explica que uma pasta fora dos locais deve ser copiada para a cópia local e mostra o caminho dela na máquina, quando configurado
- **AND** não oferece criar pasta

#### Scenario: Atualizar a lista
- **WHEN** o usuário copia uma pasta para o local aberto e clica em "Atualizar lista" com o formulário aberto
- **THEN** o formulário relê as subpastas da pasta aberta e mostra a pasta copiada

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
- **WHEN** o usuário reativa `/data/proposals/BRA-2026` e `/data/proposals` foi registrada como pasta ativa depois da remoção
- **THEN** o sistema recusa a reativação e informa a pasta ativa que a contém

#### Scenario: Apagar dados
- **WHEN** o usuário escolhe "Apagar dados" na pasta removida `BRA-2026` e digita `BRA-2026`
- **THEN** o sistema apaga o registro da pasta e todos os dados gerados para ela, e a pasta some do formulário
- **AND** os arquivos originais e os arquivos gerados na pasta de destino continuam onde estão

#### Scenario: Apagar dados sem a confirmação
- **WHEN** o nome digitado não é o da pasta, ou a pasta ainda está ativa
- **THEN** o sistema recusa e não apaga nada
