# Proposal

## Why

Em 02/12/2026 a pasta `/data/proposals` foi registrada como pasta raiz, além de `/data/proposals/BRA-2026`, que já estava registrada. O inventário tratou `BRA-2026` como uma oportunidade e duplicou os 2.045 arquivos, pondo na fila 1.844 análises repetidas (pausadas e removidas, com a duplicação, no mesmo dia). Pastas raiz aninhadas nunca fazem sentido: os mesmos arquivos seriam inventariados e analisados duas vezes.

## What Changes

- O registro recusa uma pasta que contém uma pasta raiz já registrada ou que está dentro de uma; registrar de novo a mesma pasta continua só iniciando um novo inventário.
- No navegador de pastas do formulário, a pasta aberta nessas condições mostra o motivo e o botão de registro fica desabilitado; as pastas que contêm uma pasta registrada aparecem marcadas.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `opportunity-inventory`: o registro de pasta raiz recusa pastas aninhadas com as já registradas.

## Impact

- Backend: regra de domínio da sobreposição de caminhos; caso de uso de registro e listagem de pastas.
- Frontend: diálogo "Registrar pasta de propostas".
