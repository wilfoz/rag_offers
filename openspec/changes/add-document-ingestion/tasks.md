# Tasks

## 1. Extração

- [x] 1.1 Implementar extratores de PDF (com reconhecimento de texto opcional), DOCX e XLSX
- [x] 1.2 Implementar a abertura de ZIP com limite de tamanho e de profundidade
- [x] 1.3 Implementar a leitura de KMZ (traçado, extensão, municípios)
- [x] 1.4 Definir a regra do que é analisado em pastas volumosas (por exemplo a remessa de 484 arquivos da 2026-050)

## 2. Classificação e versões

- [x] 2.1 Implementar a classificação por seção da pasta e por conteúdo
- [x] 2.2 Implementar a detecção de remessa e revisão pelo caminho e pelo nome
- [x] 2.3 Implementar a eliminação de duplicidade por hash

## 3. Camada de modelos

- [x] 3.1 Criar o serviço de modelos do backend, único ponto que importa o LangChain
- [x] 3.2 Configurar os pacotes de Anthropic e Gemini e deixar o terceiro provedor como extensão
- [x] 3.3 Implementar a configuração de provedor e modelo por tarefa
- [x] 3.4 Implementar a saída estruturada com validação de esquema e uma repetição
- [x] 3.5 Implementar o registro local das chamadas no banco
- [x] 3.6 Implementar a geração de embeddings com o Gemini, gravando modelo e dimensão
- [x] 3.7 Verificar como obter citações com o Gemini, já que a camada comum de citações do LangChain cobre hoje só Anthropic e OpenAI

## 4. Busca

- [x] 4.1 Dividir os textos em trechos com seção e página
- [x] 4.2 Gerar e gravar os vetores de busca pela camada de modelos, no pgvector
- [x] 4.3 Implementar a consulta com filtros e citação obrigatória
- [x] 4.4 Implementar a resposta de informação ausente
- [x] 4.5 Implementar a tela de consulta do protótipo (`docs/prototipo-telas.md`, seção 6): filtros, só revisões vigentes, idioma, citações ligadas ao painel de origem

## 5. Verificação

- [ ] 5.1 Montar com a equipe um conjunto de perguntas com resposta conhecida das três oportunidades-piloto
- [ ] 5.2 Medir acerto e presença de citação nas respostas, por provedor
- [x] 5.3 Conferir que nenhum arquivo original foi alterado após a ingestão
