# Roteiro de mudanças (OpenSpec)

Ordem sugerida de implementação. Cada mudança está em `openspec/changes/<id>/`.

| # | Mudança | Capacidades | Requisitos | Tarefas |
|---|---|---|---|---|
| 1 | `add-foundation-and-inventory` | `opportunity-inventory`, `app-shell` | 10 | 20 |
| 2 | `add-cost-workbook-extraction` | `cost-workbook-extraction` | 13 | 22 |
| 3 | `add-offer-control-import` | `offer-control` | 4 | 9 |
| 4 | `add-document-ingestion` | `document-ingestion`, `knowledge-search`, `model-gateway` | 14 | 22 |
| 5 | `add-rfp-analysis` | `rfp-analysis` | 2 | 4 |
| 6 | `add-project-page` | `project-page`, `climate-history` | 9 | 10 |
| 7 | `add-proposal-dashboard` | `proposal-dashboard` | 8 | 9 |
| 8 | `add-proposal-assembly` | `proposal-assembly` | 10 | 16 |
| 9 | `add-opportunity-forms` | `opportunity-forms` | 2 | 7 |
| 10 | `add-supplier-quote-ranking` | `supplier-quotes` | 7 | 10 |
| 11 | `add-folder-browser` | `opportunity-inventory` | 1 (alterado) | 6 |
| 12 | `fix-nested-root-folders` | `opportunity-inventory` | 1 (alterado) | 4 |
| 13 | `add-native-folder-browse` | `opportunity-inventory` | 1 (alterado) | 11 |
| — | `add-proposal-documents` | `proposal-documents`, `opportunity-inventory`, `project-page` | 8 novos, 4 alterados | 24 |
| — | `refactor-dependency-direction` | nenhuma (manutenção da arquitetura) | — | 18 |

Em 16/12/2026 entrou a `refactor-dependency-direction`, sem mudança de comportamento: corrige quatro dependências na direção errada encontradas pela medição da distância da sequência principal (porta de transação em `shared/application`, `Change` no domínio de `proposal-assembly`, utilitários de consulta em `shared/database` e scripts de linha de comando em `backend/src/cli/`) e acrescenta o teste de arquitetura (`backend/test/architecture/`) e a medição (`npm run architecture-metrics -w backend`).

Em 16/12/2026 a `add-native-folder-browse` (13) foi arquivada: API e trabalhador rodam no Windows e leem o G:, e o registro de pasta navega pelas pastas reais do computador, com os atalhos do Google Drive. A delta da `add-root-folder-management` foi reescrita sobre esse texto, sem pasta-mãe nem cópia local. A `BRA-2026` já está registrada pelo caminho do G: (é a única pasta raiz). O "Trocar caminho" citado como planejado na `add-root-folder-management` (apontar uma pasta raiz registrada para um caminho novo sem reanalisar) não está em nenhuma mudança: se voltar a ser preciso, entra numa mudança própria.

Em 03/12/2026 entrou a `add-proposal-documents` (em andamento): só os documentos anexados à proposta na página do projeto são analisados; o passo 1 é a planilha vigente ou uma planilha-modelo de `templates/planilhas/`. Substitui o passo "analisar sob demanda a oportunidade inteira" do plano de 02/12/2026. Deve ser arquivada depois de `add-native-folder-browse`, `add-analysis-progress` e `add-root-folder-management`, que alteram a mesma capacidade; a troca de caminho da `BRA-2026` para o G: só deve ser feita com ela no ar.

Em 28/11/2026 a análise do RFP saiu de `add-document-ingestion` para `add-rfp-analysis`, e o código das mudanças 1 a 3 passou para o inglês e para clean architecture (`refactor-english-clean-architecture`, arquivada).

Em 01/12/2026 as fichas FI.ELN.GEN-06.06 saíram de `add-proposal-assembly` para `add-opportunity-forms`; decisões do orçamentista para a montagem: cópia dos templates com marcadores nomeados, fichas em branco das pastas das pilotos como modelo, e planilha de preços do cliente preenchida por sugestão do modelo confirmada pelo orçamentista.

Mudanças 1 a 8 e 10 a 13 arquivadas. A `fix-nested-root-folders` (12) foi arquivada em 02/12/2026: o registro recusa pasta que contém uma pasta raiz já registrada ou está dentro de uma, depois que o registro de `/data/proposals` duplicou o inventário de `BRA-2026` (removido no mesmo dia). O Docker não lê o drive G: (Google Drive para desktop); as oportunidades do Drive entram por cópia em `data/propostas`.  A `add-folder-browser` (11) foi arquivada em 02/12/2026: o registro da pasta de propostas passou a ser feito navegando pelas pastas do servidor, a partir da pasta montada (`PROPOSALS_DIR`).  A `add-supplier-quote-ranking` (10) foi arquivada em 02/12/2026: as pastas `3 - Cotações` das pilotos estão vazias e as amostras vieram de `004-2026/8 - Cotações e Contratos` (copiada para a cópia local); os totais extraídos de Sondagem e Topografia e Aerolevantamento conferem com a equalização da equipe (`docs/cotacoes-fornecedores.md`); as demais categorias ainda não foram extraídas. A `add-opportunity-forms` (9) está em andamento, com 6 de 7 tarefas: falta a 1.1, que aguarda a ficha 06.06B Rev.03 em branco, fornecida pela equipe em `templates/fichas/` (a cópia com nome genérico na pasta da Lote 04 está preenchida com dados da ENGIE). A `add-proposal-assembly` foi arquivada em 01/12/2026 com a tarefa 5.2 da equipe em aberto (abrir os DOCX gerados no Word e conferir a formatação); montagem conferida na ENGIE contra a proposta entregue (total de R$ [valor omitido] confere; diferenças de redação em `docs/mapeamento-templates-e-controle.md`, seção 5) e no Lote 02 (R0, aprovação e revisão com arquivo complementar). A `add-proposal-dashboard` foi arquivada em 01/12/2026 com a tarefa 4.2 da equipe em aberto (validar o dashboard com um orçamentista); os valores de controle das três planilhas-piloto conferem. A `add-project-page` foi arquivada em 01/12/2026 com a tarefa 3.1 da equipe em aberto (revisar a página das três oportunidades-piloto com um orçamentista); trouxe também a leitura da matriz de condições da Info&Cond na extração (mapa 2.1.0). A `add-rfp-analysis` foi arquivada em 30/11/2026, conferida no Lote 02 e na ENGIE (1.524 exigências e 183 riscos com a seleção padrão, 1,66 milhão de tokens de entrada por geração). A `add-document-ingestion` foi arquivada em 30/11/2026 com duas tarefas da equipe em aberto: 5.1 (validar as respostas esperadas em `backend/eval/questions.json`) e 5.2 (rodar `npm run compare-providers -w backend` nos provedores escolhidos e registrar acerto e citação). As 1.400 análises das oportunidades-piloto geraram 35.122 trechos com vetor; os originais conferem com o inventário.
