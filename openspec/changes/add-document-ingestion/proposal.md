# Proposal

## Why

Os documentos do cliente, de engenharia, de fornecedores e da ANEEL estão em PDF, DOCX, XLSX e ZIP, em várias remessas e revisões. O agente precisa ler, classificar e consultar esse conteúdo com citação da fonte para analisar o RFP e responder sobre propostas passadas.

## What Changes

- Extração de texto de PDF, DOCX, XLSX e conteúdo de ZIP, e dados de traçado de KMZ.
- Classificação por tipo de documento e controle de remessa e revisão.
- Eliminação da duplicidade entre `Documentos da Proposta` e `Proposta Entregue`.
- Busca com citação de fonte, em português e espanhol.
- Camada de modelos com LangChain: Anthropic, Gemini e um terceiro provedor, escolhidos por tarefa; embeddings do Gemini; registro local das chamadas.

## Capabilities

### New Capabilities

- `document-ingestion`: Leitura, classificação e versionamento dos documentos das oportunidades.
- `knowledge-search`: Consulta à base de documentos com citação de fonte.
- `model-gateway`: Camada única de acesso aos modelos de linguagem e de embeddings, com provedor por tarefa.

### Modified Capabilities

Nenhuma.

## Impact

- Depende de `add-foundation-and-inventory`.
- Usa modelos de linguagem em nuvem (Anthropic, Gemini e um terceiro a definir), liberados para o desenvolvimento; não usa serviço de rastreamento em nuvem.
- Alimenta a página do projeto, a análise do RFP (`add-rfp-analysis`, separada desta mudança em 28/11/2026), a montagem da proposta e o ranking de cotações.
