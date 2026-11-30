## Purpose

Analisar os documentos do cliente de uma oportunidade: exigências, riscos e mudanças entre remessas, sempre com a fonte de cada item.

## ADDED Requirements

### Requirement: Matriz de exigências e de riscos
O sistema MUST gerar, a partir dos documentos do cliente de uma oportunidade, uma matriz de exigências técnicas, comerciais, contratuais e de SMS, e uma lista de riscos, cada item com a fonte.

#### Scenario: Exigência com fonte
- **WHEN** a matriz é gerada
- **THEN** cada exigência indica o documento e a seção ou cláusula de origem

### Requirement: Comparação entre remessas
O sistema MUST comparar duas remessas de documentos do cliente e listar os documentos novos, removidos e alterados.

#### Scenario: Nova revisão do Termo de Referência
- **WHEN** a segunda remessa traz nova revisão de um documento
- **THEN** o sistema lista os trechos alterados
