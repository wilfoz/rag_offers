# rfp-analysis Specification

## Purpose
Analisar os documentos do cliente de uma oportunidade: exigências, riscos e mudanças entre remessas, sempre com a fonte de cada item.

## Requirements

### Requirement: Matriz de exigências e de riscos
O sistema MUST gerar, a partir dos documentos do cliente selecionados de uma oportunidade, uma matriz de exigências técnicas, comerciais, contratuais e de SMS, e uma lista de riscos com responsável e limite, cada item com a fonte e o trecho original.

#### Scenario: Exigência com fonte
- **WHEN** a matriz é gerada
- **THEN** cada exigência indica o documento e a seção ou cláusula de origem

#### Scenario: Risco da matriz de riscos do cliente
- **WHEN** a matriz de riscos do cliente atribui um risco à contratada sem limite
- **THEN** o risco aparece com responsável "Contratada", limite "Sem limite" e a linha de origem

#### Scenario: Item sem trecho que o comprove
- **WHEN** o modelo propõe uma exigência cujo trecho citado não está no documento
- **THEN** o item é descartado

### Requirement: Seleção dos documentos
O sistema MUST propor por padrão, nas revisões vigentes, os documentos do cliente dos tipos termo de referência, especificação técnica, edital, minuta de contrato e matriz de riscos, e MUST permitir ao orçamentista acrescentar ou retirar documentos antes de gerar a análise.

#### Scenario: Documento acrescentado
- **WHEN** o orçamentista acrescenta um memorial descritivo à seleção
- **THEN** a análise considera também esse documento

### Requirement: Atendimento sugerido e confirmado
O sistema MUST sugerir para cada exigência o atendimento "Atende", "Desvio" ou "A esclarecer", com a justificativa e, quando comparar com a planilha de custo vigente, a aba e a célula usadas; a sugestão MUST ficar marcada como sugestão até o orçamentista confirmá-la ou trocá-la.

#### Scenario: Desvio sugerido
- **WHEN** a especificação exige ensaio de arrancamento em 100% das fundações estaiadas e a planilha considera 20% das torres
- **THEN** o sistema sugere "Desvio", com a célula da planilha, e o item fica pendente de confirmação

#### Scenario: Sem planilha vigente extraída
- **WHEN** a oportunidade não tem planilha de custo vigente extraída
- **THEN** as exigências que dependem dela ficam como "A esclarecer", com o motivo

### Requirement: Lista de questionamentos
O sistema MUST reunir as exigências "A esclarecer" numa lista de questionamentos ao cliente e MUST exportar a matriz e a lista em planilha, na pasta de destino, sem sobrescrever arquivos.

#### Scenario: Exportação
- **WHEN** o orçamentista exporta a matriz
- **THEN** um arquivo novo é gravado na pasta de destino, com a fonte de cada item

### Requirement: Comparação entre remessas
O sistema MUST comparar duas remessas de documentos do cliente e listar os documentos novos, removidos e alterados, com os trechos antes e depois, e MAY sugerir o efeito de cada alteração na proposta, marcado como sugestão.

#### Scenario: Nova revisão do Termo de Referência
- **WHEN** a segunda remessa traz nova revisão de um documento
- **THEN** o sistema lista os trechos alterados

#### Scenario: Efeito sugerido
- **WHEN** a nova revisão da minuta muda a multa por atraso de 0,05% para 0,1% ao dia
- **THEN** o trecho aparece com o texto antes e depois e com um efeito sugerido, identificado como sugestão
