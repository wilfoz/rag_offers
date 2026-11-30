# knowledge-search Specification

## Purpose
Responder a perguntas sobre os documentos e as propostas da base, sempre com citação da fonte e sem misturar oportunidades ou revisões.

## Requirements

### Requirement: Resposta com fonte
O sistema MUST citar, em cada resposta, o arquivo, a seção ou cláusula e a revisão de onde a informação foi tirada.

#### Scenario: Pergunta sobre prazo
- **WHEN** o usuário pergunta o prazo de execução de uma oportunidade
- **THEN** a resposta traz o prazo e a citação do documento e da cláusula

### Requirement: Informação ausente
O sistema MUST declarar que a informação não está na base quando não houver fonte, e MUST NOT estimar valores.

#### Scenario: Preço não encontrado
- **WHEN** o usuário pergunta um preço que não consta de nenhum documento
- **THEN** o sistema responde que a informação não foi encontrada

### Requirement: Filtros
O sistema MUST permitir restringir a consulta por oportunidade, cliente, tipo de documento, tensão e período, e MUST usar por padrão as revisões vigentes.

#### Scenario: Consulta por cliente
- **WHEN** o usuário restringe a consulta a um cliente
- **THEN** apenas documentos de oportunidades desse cliente são considerados

### Requirement: Português e espanhol
O sistema MUST responder em português, MUST localizar conteúdo escrito em espanhol e MUST oferecer a tradução da resposta para o espanhol.

#### Scenario: Fonte em espanhol
- **WHEN** a informação está numa ficha escrita em espanhol
- **THEN** a resposta é dada em português, com a citação do trecho original
