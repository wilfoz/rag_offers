# Spec Delta

## Purpose

Preparar a proposta na página do projeto: indicar a planilha da proposta ou uma planilha-modelo e anexar os documentos que compõem a proposta, para que só eles sejam analisados e o orçamentista saiba o que já foi analisado.

## ADDED Requirements

### Requirement: Planilha da proposta
A página do projeto MUST mostrar, por oportunidade e lote, a planilha da proposta: a planilha de custo vigente indicada pelo usuário ou, na falta dela, uma planilha-modelo escolhida pelo usuário. O sistema MUST NOT escolher planilha nem modelo por conta própria.

#### Scenario: Planilha vigente indicada
- **WHEN** o usuário abre a página do projeto da `2026-050 - LT - ENGIE - Asa Branca`, que tem planilha vigente indicada em `2 - Estudo de Custo/2.1 - Planilha Custo`
- **THEN** o bloco "Preparação da proposta" mostra o nome do arquivo vigente e a data da extração, com acesso à tela Planilha vigente

#### Scenario: Planilha na pasta sem vigente indicada
- **WHEN** a oportunidade tem arquivos `Calculo LT` na pasta e nenhum indicado como vigente
- **THEN** o bloco informa quantas versões há na pasta e pede que o usuário indique a vigente

#### Scenario: Oportunidade sem planilha de custo
- **WHEN** a oportunidade não tem planilha de custo na pasta
- **THEN** o bloco oferece a escolha de uma planilha-modelo da pasta de templates

#### Scenario: Lotes de um estudo de leilão
- **WHEN** a oportunidade `004-2026` tem os lotes `Lote 04` e `Lote 02 (AXIA)`
- **THEN** a planilha da proposta é mostrada e escolhida para o lote selecionado na página

### Requirement: Planilha-modelo
O sistema MUST listar como planilhas-modelo os arquivos XLSX e XLSM da pasta de modelos dentro da pasta de templates, MUST registrar o modelo escolhido por oportunidade e lote e MUST tratar a indicação posterior de uma planilha vigente como substituta do modelo. O modelo MUST NOT ser extraído nem alimentar o dashboard.

#### Scenario: Modelo escolhido
- **WHEN** o usuário escolhe uma planilha-modelo para uma oportunidade sem planilha de custo
- **THEN** o bloco mostra "Planilha-modelo" com o nome do arquivo e a data da escolha, e o dashboard continua indisponível

#### Scenario: Vigente indicada depois do modelo
- **WHEN** a pasta passa a ter uma planilha `Calculo LT` e o usuário a indica como vigente
- **THEN** o modelo deixa de valer para aquele lote e o bloco mostra a planilha vigente

#### Scenario: Pasta de modelos vazia ou ausente
- **WHEN** não há nenhuma planilha-modelo na pasta de templates
- **THEN** o bloco informa que nenhum modelo foi fornecido e onde colocá-lo, sem permitir a escolha

#### Scenario: Modelo apagado da pasta de templates
- **WHEN** o modelo escolhido não existe mais na pasta de templates
- **THEN** o bloco mostra o nome registrado com o aviso "modelo não encontrado na pasta de templates"

### Requirement: Anexo de documentos
A página do projeto MUST permitir anexar à proposta arquivos já inventariados na pasta da oportunidade, escolhidos numa árvore que reproduz as pastas e subpastas da oportunidade em qualquer profundidade, com busca por nome e escolha de uma pasta inteira em qualquer nível. O sistema MUST NOT copiar, mover nem alterar os arquivos anexados, e MUST NOT aceitar arquivo de outra oportunidade ou removido do inventário.

#### Scenario: Anexar documentos do cliente
- **WHEN** o usuário anexa, na `2026-050 - LT - ENGIE - Asa Branca`, a pasta `1- Documentos do Cliente/01 - 25.03.2026`
- **THEN** todos os arquivos inventariados dessa pasta passam a ser documentos da proposta e aparecem na seção "Documentos da proposta"

#### Scenario: Navegar pelas subpastas
- **WHEN** o usuário abre a lista de arquivos da `004-2026` e expande `8 - Cotações e Contratos`
- **THEN** a lista mostra as subpastas `Contratos`, `Fornecimentos` e `Propostas`, cada uma recolhida e com o total de arquivos que contém; ao expandir `Contratos` aparece a subpasta `Capital GEO`; em cada pasta, as subpastas vêm antes dos arquivos

#### Scenario: Escolher uma subpasta inteira
- **WHEN** o usuário marca a subpasta `8 - Cotações e Contratos/Contratos`
- **THEN** são escolhidos os arquivos dessa subpasta e das que ela contém, e a pasta `8 - Cotações e Contratos` aparece como parcialmente escolhida

#### Scenario: Busca na árvore
- **WHEN** o usuário busca um nome de arquivo
- **THEN** a árvore mostra só as pastas no caminho dos arquivos encontrados, já expandidas

#### Scenario: Pasta inteira durante a busca
- **WHEN** o usuário busca `sondagem` e marca a pasta `8 - Cotações e Contratos`
- **THEN** são escolhidos só os arquivos dessa pasta e das subpastas encontrados na busca, e os demais arquivos da pasta continuam sem escolha

#### Scenario: Situação visível antes de anexar
- **WHEN** o usuário abre a lista de arquivos para anexar
- **THEN** cada arquivo mostra se já está anexado e a sua situação de análise, e os já anexados não podem ser escolhidos de novo

#### Scenario: Arquivo de outra oportunidade
- **WHEN** o pedido de anexo traz um arquivo que pertence a outra oportunidade
- **THEN** o sistema recusa o pedido e nenhum arquivo é anexado

#### Scenario: Arquivo removido
- **WHEN** o pedido de anexo traz um arquivo marcado como removido no último inventário
- **THEN** o sistema recusa esse arquivo, informa o motivo e anexa os demais

#### Scenario: Originais intactos
- **WHEN** documentos são anexados e analisados
- **THEN** os arquivos da pasta da oportunidade continuam com o mesmo tamanho, data de modificação e conteúdo

### Requirement: Situação da análise do anexo
Ao anexar, o sistema MUST informar a situação de cada documento: já analisado (com a data), mesmo conteúdo de outro documento já analisado na oportunidade, na fila, fora da análise (com o motivo) ou apenas na nuvem. Só o documento que precisa de análise MUST entrar na fila.

#### Scenario: Documento já analisado
- **WHEN** o usuário anexa um documento analisado em 30/11/2026 e sem alteração desde então
- **THEN** o sistema informa "Já analisado em 30/11/2026" e não o põe na fila

#### Scenario: Documento nunca analisado
- **WHEN** o usuário anexa um PDF ainda não analisado
- **THEN** o sistema informa "Na fila" e põe a análise do arquivo na fila

#### Scenario: Documento alterado depois da análise
- **WHEN** o usuário anexa um documento analisado cujo tamanho ou data mudou e cujo conteúdo é outro
- **THEN** o sistema informa que o documento mudou desde a análise e põe a nova análise na fila

#### Scenario: Mesmo conteúdo na mesma oportunidade
- **WHEN** o usuário anexa um arquivo de `4 - Documentos da Proposta` idêntico, pelo conteúdo, a um de `5 - Proposta Entregue` já analisado
- **THEN** o sistema informa "Mesmo conteúdo de <caminho do arquivo analisado>, já analisado" e não extrai o texto nem gera vetores de novo

#### Scenario: Analisado só em outra oportunidade
- **WHEN** o arquivo anexado tem o mesmo conteúdo de um documento analisado em outra oportunidade
- **THEN** o sistema informa em qual oportunidade ele já foi analisado e mesmo assim o põe na fila desta oportunidade, sem misturar os dados

#### Scenario: Arquivo fora da análise
- **WHEN** o usuário anexa um arquivo `.dwg`
- **THEN** o documento fica anexado com a situação "Fora da análise · DWG fora da análise" e não entra na fila

#### Scenario: Arquivo apenas na nuvem
- **WHEN** o usuário anexa um arquivo do Google Drive que não está disponível no computador
- **THEN** o documento fica anexado com a situação "Apenas na nuvem", com a orientação de deixá-lo disponível offline, e não entra na fila

#### Scenario: Conteúdo ilegível ao conferir
- **WHEN** o sistema não consegue ler o arquivo para conferir o conteúdo no momento do anexo
- **THEN** o documento fica anexado, a situação mostra o erro de leitura e o arquivo não é dado como analisado

### Requirement: Lista dos documentos da proposta
A página do projeto MUST listar os documentos anexados, por seção da pasta, com nome, remessa ou revisão, data do anexo e situação da análise atualizada, e MUST se atualizar sozinha enquanto houver documento anexado na fila.

#### Scenario: Documento terminando a análise
- **WHEN** o trabalhador conclui a análise de um documento anexado com a página aberta
- **THEN** a situação do documento passa de "Na fila" a "Analisado em <data>" sem recarregar a página

#### Scenario: Falha na análise
- **WHEN** a análise de um documento anexado falha
- **THEN** a lista mostra a situação "Falha na análise" com o motivo registrado

#### Scenario: Nenhum documento anexado
- **WHEN** a oportunidade não tem documento anexado
- **THEN** a seção informa que nenhum documento foi anexado e oferece "Anexar documentos"

### Requirement: Retirada de documento
O sistema MUST permitir retirar um documento da proposta. A retirada MUST cancelar a análise ainda pendente desse arquivo, MUST manter as análises já concluídas e MUST NOT tocar no arquivo original.

#### Scenario: Retirar documento analisado
- **WHEN** o usuário retira um documento já analisado
- **THEN** o documento sai da lista, a análise dele continua disponível para consulta e alterações futuras do arquivo não são analisadas

#### Scenario: Retirar documento na fila
- **WHEN** o usuário retira um documento que ainda está na fila
- **THEN** a tarefa pendente de análise é cancelada

### Requirement: Andamento pelos documentos anexados
A situação da análise da oportunidade e o andamento mostrado na lista de oportunidades MUST contar só os documentos anexados: arquivos não anexados MUST NOT aparecer como "a analisar".

#### Scenario: Oportunidade nova no inventário
- **WHEN** o inventário registra uma oportunidade nova com 300 arquivos e nenhum anexado
- **THEN** a oportunidade aparece como "Não analisada" com 0 documentos a analisar e nenhuma tarefa de análise entra na fila

#### Scenario: Andamento dos anexados
- **WHEN** uma oportunidade tem 20 documentos anexados analisáveis, 5 analisados e 15 na fila
- **THEN** a lista de oportunidades mostra "5 de 20 analisados · 15 na fila"

### Requirement: Análises existentes preservadas
Na entrada desta capacidade, o sistema MUST tornar documentos anexados os arquivos que já têm análise registrada, sem reanalisá-los, e MUST cancelar as análises pendentes na fila de arquivos que não ficaram anexados. Análises em execução terminam normalmente; a de trabalhador interrompido, que seria retomada como pendente, também é cancelada.

#### Scenario: Oportunidades-piloto
- **WHEN** a capacidade entra em uso com as análises das oportunidades-piloto já gravadas
- **THEN** os arquivos analisados da `2026-050 - LT - ENGIE - Asa Branca` e da `004-2026` aparecem como documentos anexados com a situação "Já analisado", e nenhuma análise nova entra na fila

#### Scenario: Fila pendente de arquivo não anexado
- **WHEN** a capacidade entra em uso com análises pendentes na fila de arquivos que nunca foram analisados
- **THEN** essas análises são canceladas, o arquivo fica "Não anexado" e volta a ser analisado só se o orçamentista anexá-lo
