# Proposal

## Why

Hoje o inventário põe na fila a análise de todo arquivo novo ou alterado da pasta, e a página do projeto oferece "Iniciar análise" para a oportunidade inteira. Na `BRA-2026` do Google Drive isso significa mais 38 oportunidades e 13.436 arquivos, a maior parte sem utilidade para a proposta (fotos, versões antigas, cotações, gestão interna), com custo de tempo e de chamadas aos modelos.

Em 03/12/2026 o orçamentista definiu o novo fluxo, para evitar análise de documentos desnecessários:

1. indicar a planilha da proposta ou um modelo;
2. entrar na página da proposta;
3. anexar os documentos importantes que compõem ou vão compor a proposta (engenharia, documentos do cliente etc.);
4. o sistema informa se o documento já foi analisado;
5. os demais processos continuam os mesmos.

Decisões do orçamentista no mesmo dia: anexar é escolher arquivos que já estão na pasta da oportunidade (nada é enviado nem copiado); o inventário continua registrando todos os arquivos, mas só analisa os anexados; o passo 1 é a planilha de custo vigente ou, quando ainda não há planilha, uma planilha-modelo; documento com o mesmo conteúdo de um já analisado na oportunidade não é analisado de novo, e o que só foi analisado em outra oportunidade é informado, mas analisado nesta.

Atende aos passos 2, 6 e 7 do workflow do levantamento (`docs/levantamento-requisitos.md`): o passo 2 deixa de analisar tudo e passa a analisar só os documentos indicados; o passo 6 ganha a escolha do modelo quando não há planilha; o passo 7 (arquivos complementares) passa a ser o anexo. Substitui o passo 2 do plano de 02/12/2026 (`add-on-demand-analysis`, que pediria a análise da oportunidade inteira e não foi criada).

## What Changes

- **Planilha da proposta:** na página do projeto, um bloco "Preparação da proposta" mostra o passo 1: a planilha de custo vigente (indicada como hoje, na tela Planilha vigente) ou, se ainda não houver planilha na pasta, a escolha de uma planilha-modelo da pasta de templates. O modelo fica registrado por oportunidade e lote; indicar a planilha vigente depois substitui o modelo.
- **Documentos da proposta:** nova seção na página do projeto com os documentos anexados e a ação "Anexar documentos", que abre a lista dos arquivos inventariados da oportunidade, por seção da pasta, com busca e escolha de pasta inteira. Cada arquivo mostra a situação antes de ser anexado. "Retirar" desfaz o anexo sem apagar a análise.
- **Situação do anexo:** ao anexar, o sistema informa, por documento: "Já analisado em <data>"; "Mesmo conteúdo de <arquivo>, já analisado"; "Também analisado em <outra oportunidade>" (e analisado nesta); "Na fila"; "Fora da análise" com o motivo; ou "Apenas na nuvem".
- **BREAKING — Análise só dos anexados:** o inventário continua registrando todos os arquivos, mas só põe na fila os anexados novos ou alterados. Arquivo anexado que muda é reanalisado sozinho. Sai o "Iniciar análise" da oportunidade inteira; no lugar, a página orienta a anexar os documentos.
- **Análises existentes preservadas:** os arquivos que já têm análise (oportunidades-piloto) passam a ser documentos anexados, para que nada se perca e as alterações continuem sendo analisadas. As análises pendentes na fila de arquivos não analisados são canceladas (decisão do orçamentista de 03/12/2026); para analisar um deles, basta anexá-lo.
- **Contagens:** a situação da análise da oportunidade e o andamento da lista de oportunidades passam a contar só os documentos anexados.
- **Demais processos sem mudança:** consulta, preenchimento da página pelos documentos, análise do RFP, montagem, fichas, cotações e dashboard continuam iguais e usam os documentos analisados.

## Capabilities

### New Capabilities

- `proposal-documents`: preparação da proposta na página do projeto: planilha da proposta ou modelo, anexo dos documentos que compõem a proposta e situação da análise de cada um.

### Modified Capabilities

- `opportunity-inventory`: a análise incremental passa a encaminhar só os arquivos anexados à proposta; o arquivo vigente de estudo de custo convive com a planilha-modelo.
- `project-page`: a oportunidade sem documento analisado deixa de oferecer "Iniciar análise" e passa a oferecer o anexo; os documentos-fonte distinguem os anexados.

## Impact

- **Banco:** migração nova com as tabelas `proposal_document` (documentos anexados) e `cost_study_template` (modelo por oportunidade e lote), e carga inicial dos anexos a partir das análises existentes.
- **Backend (módulo `inventory`):** regra de domínio da situação do anexo; casos de uso de anexar, retirar e escolher modelo; o inventário enfileira só anexados; consultas de situação e de andamento contam anexados; rotas `GET/POST /api/opportunities/:id/proposal-documents`, `DELETE /api/opportunities/:id/proposal-documents/:fileId`, `GET /api/cost-templates` e `PUT/DELETE /api/opportunities/:id/cost-template`.
- **Backend (módulo `documents`):** arquivo anexado com o mesmo conteúdo de um documento já analisado na oportunidade é registrado como cópia, sem nova extração nem vetores.
- **Backend (módulo `project-page`):** sai `startAnalysis` e a rota `POST /api/opportunities/:id/project/analysis`.
- **Frontend:** página do projeto (bloco "Preparação da proposta", seção "Documentos da proposta", diálogo "Anexar documentos"), banner da oportunidade não analisada, frase de abertura da página Oportunidades, tipos e serviço da API.
- **Configuração:** planilhas-modelo em `TEMPLATES_DIR/planilhas/`, fora do git; o modelo em branco deve ser fornecido pela equipe.
- **Dependências:** `add-native-folder-browse`, `add-analysis-progress` e `add-root-folder-management` devem ser arquivadas antes, porque alteram a mesma capacidade `opportunity-inventory` e a lista de oportunidades. A troca de caminho da `BRA-2026` para o G: (planejada em `add-root-folder-management`) só deve ser feita com esta mudança no ar; antes dela, entrariam 13 mil análises na fila.
