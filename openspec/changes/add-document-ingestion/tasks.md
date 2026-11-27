# Tasks

## 1. Extração

- [ ] 1.1 Implementar extratores de PDF (com reconhecimento de texto opcional), DOCX e XLSX
- [ ] 1.2 Implementar a abertura de ZIP com limite de tamanho e de profundidade
- [ ] 1.3 Implementar a leitura de KMZ (traçado, extensão, municípios)
- [ ] 1.4 Definir a regra do que é analisado em pastas volumosas (por exemplo a remessa de 484 arquivos da 2026-050)

## 2. Classificação e versões

- [ ] 2.1 Implementar a classificação por seção da pasta e por conteúdo
- [ ] 2.2 Implementar a detecção de remessa e revisão pelo caminho e pelo nome
- [ ] 2.3 Implementar a eliminação de duplicidade por hash

## 3. Camada de modelos

- [ ] 3.1 Criar o serviço de modelos do backend, único ponto que importa o LangChain
- [ ] 3.2 Configurar os pacotes de Anthropic e Gemini e deixar o terceiro provedor como extensão
- [ ] 3.3 Implementar a configuração de provedor e modelo por tarefa
- [ ] 3.4 Implementar a saída estruturada com validação de esquema e uma repetição
- [ ] 3.5 Implementar o registro local das chamadas no banco
- [ ] 3.6 Implementar a geração de embeddings com o Gemini, gravando modelo e dimensão
- [ ] 3.7 Verificar como obter citações com o Gemini, já que a camada comum de citações do LangChain cobre hoje só Anthropic e OpenAI

## 4. Busca

- [ ] 4.1 Dividir os textos em trechos com seção e página
- [ ] 4.2 Gerar e gravar os vetores de busca pela camada de modelos, no pgvector
- [ ] 4.3 Implementar a consulta com filtros e citação obrigatória
- [ ] 4.4 Implementar a resposta de informação ausente
- [ ] 4.5 Implementar a tela de consulta do protótipo (`docs/prototipo-telas.md`, seção 6): filtros, só revisões vigentes, idioma, citações ligadas ao painel de origem

## 5. Análise do RFP

- [ ] 5.1 Implementar a tela Análise do RFP (exigências, riscos e comparação entre remessas) conforme o protótipo complementar
- [ ] 5.2 Implementar a matriz de exigências e a lista de riscos
- [ ] 5.3 Implementar a comparação entre remessas

## 6. Verificação

- [ ] 6.1 Montar com a equipe um conjunto de perguntas com resposta conhecida das três oportunidades-piloto
- [ ] 6.2 Medir acerto e presença de citação nas respostas, por provedor
- [ ] 6.3 Conferir que nenhum arquivo original foi alterado após a ingestão
