## ADDED Requirements

### Requirement: Andamento da análise
A página Oportunidades MUST mostrar o andamento da análise de cada oportunidade com arquivos na fila de análise (tarefas pendentes ou em execução): uma barra com os arquivos analisados sobre os analisáveis e a quantidade na fila. Os arquivos fora da análise e os disponíveis só na nuvem MUST NOT contar como analisáveis. Enquanto houver arquivo na fila, a situação da oportunidade MUST ser "Em análise" e a página MUST se atualizar sozinha, sem recarregar.

#### Scenario: Análise em andamento
- **WHEN** uma oportunidade tem 100 arquivos analisáveis, 40 já analisados e 60 na fila
- **THEN** a linha mostra "Em análise", uma barra em 40% e "40 de 100 analisados · 60 na fila"
- **AND** o topo da lista mostra "Análise em andamento" com o total na fila

#### Scenario: Fila andando
- **WHEN** o trabalhador conclui mais arquivos enquanto a página está aberta
- **THEN** a barra e as contagens avançam sem o usuário recarregar a página

#### Scenario: Fila vazia
- **WHEN** não há mais arquivo na fila
- **THEN** a barra e o resumo saem, a situação passa a "Analisada" ou "Com alterações" e a página para de se atualizar

#### Scenario: Arquivo esperando na fila
- **WHEN** uma oportunidade tem arquivos na fila, mas nenhum em execução no momento
- **THEN** a situação continua "Em análise"
