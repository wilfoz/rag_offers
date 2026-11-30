# model-gateway Specification

## Purpose
Concentrar num único serviço do backend todas as chamadas a modelos de linguagem e de embeddings, para que o provedor de cada tarefa possa ser trocado por configuração e cada chamada fique registrada.

## Requirements

### Requirement: Acesso único aos modelos
O sistema MUST fazer todas as chamadas a modelos de linguagem e de embeddings por um único serviço do backend, e nenhum outro módulo MUST depender diretamente do LangChain ou do SDK de um provedor.

#### Scenario: Módulo de cotações
- **WHEN** o módulo de cotações precisa extrair os itens de um PDF
- **THEN** ele chama a tarefa `extrair cotação` do serviço de modelos

### Requirement: Provedor por tarefa
O sistema MUST permitir configurar, para cada tarefa, o provedor e o modelo entre Anthropic, Gemini e os demais provedores cadastrados, sem alteração de código.

#### Scenario: Troca de provedor
- **WHEN** a configuração da tarefa `classificar documento` passa de um provedor para outro
- **THEN** as próximas classificações usam o novo modelo

#### Scenario: Provedor não cadastrado
- **WHEN** a configuração aponta para um provedor sem credencial
- **THEN** o sistema recusa a configuração e informa o motivo

### Requirement: Saída estruturada validada
O sistema MUST validar contra um esquema toda resposta de tarefa de extração ou de classificação e MUST tratar como falha a resposta que não atende ao esquema.

#### Scenario: Resposta fora do esquema
- **WHEN** o modelo devolve uma cotação sem o campo de preço unitário
- **THEN** a tarefa repete a chamada uma vez e, se persistir, registra a falha sem gravar o item

### Requirement: Embeddings
O sistema MUST gerar os vetores de busca com o modelo de embeddings do Gemini, MUST gravar com cada vetor o modelo e a dimensão usados e MUST exigir a reindexação completa para trocar de modelo.

#### Scenario: Troca do modelo de embeddings
- **WHEN** o modelo de embeddings configurado difere do gravado nos vetores
- **THEN** a busca é bloqueada até a reindexação terminar

### Requirement: Registro local das chamadas
O sistema MUST registrar no próprio banco cada chamada a modelo, com tarefa, provedor, modelo, duração, quantidade de tokens e resultado, e MUST NOT enviar perguntas ou trechos de documentos a serviço de rastreamento externo.

#### Scenario: Consulta ao registro
- **WHEN** o usuário consulta as chamadas de uma análise
- **THEN** o sistema lista as chamadas com provedor, modelo, duração e tokens

### Requirement: Comparação entre provedores
O sistema MUST permitir rodar o conjunto de testes de uma tarefa em mais de um provedor e comparar acerto, custo e tempo.

#### Scenario: Antes de trocar o modelo
- **WHEN** o conjunto de testes da tarefa `responder com fontes` é rodado em dois provedores
- **THEN** o resultado mostra, por provedor, o acerto, a presença de citação, os tokens e o tempo
