# Design

## Context

Projeto sem código. As propostas ficam em `G:\...\BRA-2026` (atalho do Google Drive) e os templates em `C:\Users\wilerson.rufino\Desktop\DEV\RAG`. O usuário decidiu desenvolver em Docker, com NestJS e Angular, e adiar hospedagem e controle de acesso. A regra do painel atual que proíbe servidor e envio de dados a serviços externos não se aplica a este projeto. A pasta 2026-050 tem cerca de 10 GB.

## Goals / Non-Goals

**Goals:**
- Subir o ambiente com um comando.
- Inventário idempotente e incremental.
- Nenhuma escrita nas pastas de propostas.

**Non-Goals:**
- Hospedagem, autenticação e perfis de acesso.
- Leitura do conteúdo dos arquivos (mudanças seguintes).

## Decisions

### Linguagem: TypeScript em todo o projeto

O painel atual (`lt-ofertas-dashboard`) já tem, em TypeScript, o leitor de planilhas, a extração e as regras de KPI, com testes. A mesma linguagem serve ao backend e ao Angular. Alternativa: Python com FastAPI, descartada por exigir reescrever a extração; o custo aceito é ter bibliotecas mais fracas para DOCX e PDF digitalizado.

### Backend: NestJS

Mesma organização do Angular (módulos, injeção de dependência), validação de entrada e documentação da API. O frontend consome só esta API.

### Reaproveitar a biblioteca do painel atual

Os arquivos de `src/lib` do `lt-ofertas-dashboard` (leitor, extração, modelo, KPIs) e os seus testes são copiados para um pacote compartilhado do novo projeto, com a origem registrada. O painel atual não é alterado.

### Frontend: Angular com TypeScript

Escolha do solicitante. Aplicação separada, em contêiner próprio, que consome a API. Alternativas consideradas: React e páginas geradas no servidor.

### Tarefas longas em fila apoiada no PostgreSQL, com processo trabalhador separado

A extração de uma planilha e a ingestão de uma remessa levam minutos e não podem travar a interface. Para até 5 usuários, a fila no próprio banco dispensa mais um serviço. Alternativa: Redis com fila dedicada.

### LangChain só na camada de modelos

Os modelos serão da Anthropic, do Gemini e de um terceiro provedor a definir. O LangChain entra para três coisas: interface única de modelo, saída estruturada e busca vetorial no pgvector. Fica atrás de um serviço próprio do backend, e nenhum outro módulo o importa. Leitura de planilhas, origem dos valores e indicadores continuam em código próprio. Alternativas: Vercel AI SDK (mais simples, busca vetorial básica) e SDKs oficiais de cada provedor. Detalhes na mudança `add-document-ingestion`.

### Banco: PostgreSQL com pgvector

Um único serviço atende os dados estruturados e a busca semântica. Alternativas: SQLite (sem acesso simultâneo) e banco vetorial separado (mais um serviço para operar).

### Pastas de origem montadas como somente leitura

Evita qualquer alteração nos originais. A pasta de destino escolhida pelo usuário para os arquivos gerados é montada à parte, e nela o sistema só cria arquivos novos.

### Mudança detectada por caminho, tamanho e data de modificação

É barato em pastas de vários GB. O hash do conteúdo é calculado só quando tamanho ou data mudam, para confirmar.

### Arquivo vigente indicado pelo usuário

As pastas guardam até 17 versões da mesma planilha; deduzir a oficial pelo nome é arriscado.

### Arquivo vigente por escopo

Nos estudos de leilão, cada lote tem a sua planilha de custo numa subpasta da seção de estudo de custo (`4 - Estudo de Custo/Lote 04`). O arquivo vigente é registrado por oportunidade e escopo: nas oportunidades comuns há um único escopo; nos estudos de leilão, cada subpasta é um escopo. Decisão do solicitante em 27/11/2026.

## Risks / Trade-offs

- Montar a unidade `G:` do Google Drive em contêiner no Windows pode falhar ou ser lento → validar na primeira tarefa; alternativa: sincronizar uma cópia local das oportunidades-piloto.
  - **Resultado (27/11/2026):** a montagem falha. O Docker Desktop não compartilha a unidade virtual do Google Drive e monta um diretório vazio no lugar; a montagem somente leitura em si funciona (escrita recusada com `Read-only file system`) e a pasta de templates, no `C:`, aparece normalmente. Decisão do solicitante: cópia local das oportunidades-piloto em `data/propostas/BRA-2026` (ignorada pelo git), feita com `robocopy` e montada como somente leitura. Da pasta `004-2026` (180 GB) só são copiados `4 - Estudo de Custo/Lote 04` e `4 - Estudo de Custo/Lote 02 (AXIA)`. Mudanças no Drive exigem repetir a cópia.
- Arquivos apenas na nuvem (não baixados) → registrar como indisponíveis, sem forçar o download.
- Uso previsto de até 5 orçamentistas ao mesmo tempo → atendido pelo PostgreSQL; rever só se o número crescer.

## Notas da implementação

- **Arquivos apenas na nuvem:** dentro do contêiner não se veem os atributos do Windows que marcam um arquivo não baixado do Google Drive. São marcados como `apenas na nuvem` os atalhos de arquivos nativos do Google (`.gdoc`, `.gsheet`, `.gslides` e afins), cujo conteúdo só existe na nuvem; nenhum deles é lido nem tem hash calculado. Com a cópia local das oportunidades-piloto, os demais arquivos já estão no disco.
- **Arquivos ignorados:** `desktop.ini`, `Thumbs.db`, `.DS_Store` e as travas do Office (`~$…`) não são inventariados.
- **Encaminhar para análise** é pôr uma tarefa `analisar_arquivo` na fila, uma por arquivo novo ou alterado (exceto DWG e apenas na nuvem). O executor dessas tarefas chega nas mudanças seguintes; até lá, elas ficam pendentes.
- **Versões da planilha de custo:** planilhas `.xlsm`, `.xlsx` ou `.xls` da seção de estudo de custo com "Calculo LT" no nome ou com pelo menos 15 MB (o limite do painel atual), porque a planilha vigente do Lote 04 não tem "Calculo LT" no nome. As que estão em pastas de obsoletas, stand-by ou referência aparecem marcadas, não escondidas.
- **TypeScript:** o projeto usa a versão 6.0, exigida pelo Angular 22; o pacote compartilhado fica na 5.6, a da origem (ver `packages/planilhas/ORIGEM.md`). O NestJS 12 só é distribuído como ESM, por isso o backend é ESM.

## Verificação com as oportunidades-piloto (27/11/2026)

- **Contagem (tarefa 4.2):** o inventário da cópia local registrou 1.367 arquivos em `2026-050 - LT - ENGIE - Asa Branca`, 140 em `004-2026/4 - Estudo de Custo/Lote 04` e 94 em `004-2026/4 - Estudo de Custo/Lote 02 (AXIA)`, 1.601 no total. A listagem da pasta real no `G:` (robocopy `/L`, sem copiar) deu 1.368, 143 e 94 arquivos; a diferença são 4 arquivos `desktop.ini`, que não são inventariados. Ficaram fora da análise 201 arquivos DWG, todos da 2026-050, e 1.400 arquivos foram encaminhados para análise.
- **Repetição (tarefa 4.3):** o segundo inventário marcou os 1.601 arquivos como inalterados, sem novos, alterados nem removidos, e não encaminhou nenhum arquivo; a fila continuou com as mesmas 1.400 tarefas de análise.
- **Versões da planilha de custo:** 19 na 2026-050; 8 no Lote 02 (AXIA) e 40 no Lote 04, com as vigentes citadas no levantamento entre elas. Nenhum vigente foi indicado: a escolha é do orçamentista.
