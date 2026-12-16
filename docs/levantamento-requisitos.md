# RAG-OFERTAS — Levantamento de Requisitos (v1.3)

**Data:** 26/11/2026 · **Status:** rascunho para validação da equipe de ofertas

**Mudanças da v1.3:** definida a camada de modelos: LangChain restrito a troca de modelo, saída estruturada e busca vetorial, atrás de um serviço próprio; modelos da Anthropic, do Gemini e de um terceiro provedor a definir, escolhidos por tarefa; embeddings do Gemini; registro local das chamadas, sem LangSmith. Nova capacidade `model-gateway`. Especificações: 13 capacidades, 79 requisitos.

**Mudanças da v1.2:** prototipadas as cinco telas que faltavam (`Prototipagem/RAG Ofertas - telas complementares.html`): Oportunidades, Planilha vigente, Montar proposta, Fichas e Análise do RFP. Margem-alvo do dashboard: lida da planilha, com padrão de 16%. Especificações: 73 requisitos.

**Mudanças da v1.1:** incorporado o protótipo das telas (`Prototipagem/`, descrito em `prototipo-telas.md`): quatro páginas, painel de origem e sistema de design Broadsheet. Criada a capacidade `app-shell`; o vento passa a ser medido pela rajada máxima média mensal. Os templates e o Controle de Ofertas passaram para a pasta `templates/`. Especificações: 12 capacidades, 72 requisitos, 116 tarefas.

**Mudanças da v1.0:** backend em NestJS (TypeScript), reaproveitando o extrator do painel atual `lt-ofertas-dashboard` (ver `analise-dashboard-existente.md`); KPI de atividade confirmado como quantidade ÷ (equipes × meses); confirmadas as diferenças de números em relação ao painel atual; a regra do painel atual sobre servidor e dados externos não se aplica a este projeto.

**Mudanças da v0.9:** definida a stack: backend em Python com FastAPI, frontend em Angular, banco PostgreSQL com pgvector, tudo em Docker.

**Mudanças da v0.8:** Open-Meteo no plano gratuito, a princípio; peso das torres pela aba `Torres`; as abas `RT`, `HT`, `DT`, `BDI` e `K` entram na lista oficial; a aba `DesEquipos` passa a ser lida. Não há pendências de escopo abertas.

**Mudanças da v0.7:** a base `base.json` será usada só para a carga inicial e depois descartada; o bloco `fin` é ignorado; o dashboard mostra a margem bruta da aba `BDI`; histórico climático de 5 anos; confirmado o arquivo vigente da Axia Lote 02. Especificações atualizadas (64 requisitos).

**Mudanças da v0.6:** incorporadas as respostas às pendências e analisada a base `BASE/base.json`, que já contém KPIs de 78 ofertas (ver `mapeamento-base-json.md`). Decisões novas na seção 2: Open-Meteo, indicadores financeiros, KPIs conforme a base, modelos de planilha de preços e cronograma, histograma em quantidade, pasta de destino, ranking, até 5 usuários, fundações sem obra civil, extensão pela aba `Datos`. As especificações OpenSpec foram atualizadas (63 requisitos, 102 tarefas).

**Mudanças da v0.5:** concluído o mapeamento das três planilhas-piloto, dos dois templates e do Controle de Ofertas (ver `mapeamento-calculo-lt.md` e `mapeamento-templates-e-controle.md`). Principais resultados: as três planilhas seguem o mesmo modelo; as séries de 1 a 5 são uma aba por linha de transmissão ou trecho (CR = cronograma de serviços, S = serviços, H = histograma, Risk = riscos, R = resumo de custo e venda, D = desembolsos); os indicadores do dashboard já existem nas abas `RT`, `R{n}`, `S{n}`, `BDI` e `HT`, que precisam entrar na lista oficial; três abas da lista têm outra grafia na planilha (`Conductores`, `Señalizacion`, `Travesias`). Os requisitos foram convertidos em 8 mudanças no formato OpenSpec (ver `roteiro-de-mudancas.md`).

**Mudanças da v0.4:** o piloto passa a incluir todos os documentos das três oportunidades, e não só as planilhas de custo; liberado o uso de modelo em nuvem com dados reais de preço no desenvolvimento; descargas atmosféricas retiradas do escopo climático; esclarecido que as séries de 1 a 5 são abas individuais da planilha de custo.

**Mudanças da v0.3:** incorporadas as respostas do solicitante às perguntas em aberto: planilhas-piloto, abas oficiais do "Calculo LT", templates, indicadores do dashboard, dados climáticos, critérios do ranking de cotações, preenchimento das fichas FI.ELN.GEN-06.06, Controle de Ofertas, idioma e ambiente (Docker, em desenvolvimento). As decisões estão na seção 2 e o que continua pendente, na seção 10.

**Mudanças da v0.2:** incorporado o workflow de 10 passos sugerido pelo solicitante (seção 4). Isso acrescentou o banco de dados persistente, a página do projeto, o dashboard, a montagem da proposta a partir de template, a análise de cotações de fornecedores e o histórico climático; ampliou a ingestão para engenharia, fornecedores e ANEEL; e alterou a recomendação de plataforma (seção 9).

**Base deste documento:** leitura da estrutura de pastas de `BRA-2026` (nomes, tipos e tamanhos de arquivo), quatro respostas de escopo e o workflow sugerido. Nenhum arquivo foi aberto ainda; tudo o que depende de conteúdo está marcado como "a confirmar". A listagem geral foi cortada em 2.000 itens, portanto os totais são parciais. Projetos vistos em detalhe: 2026-018, 2026-024 e 2026-050.

---

## 1. Objetivo

Um agente especialista em ofertas e orçamentos de construção de linhas de transmissão que analisa a documentação de cada oportunidade (cliente, engenharia, fornecedores, ANEEL), mantém uma página e um dashboard por proposta, monta e revisa a proposta a partir de um template e compara cotações de fornecedores, seguindo os modelos e planilhas das propostas já realizadas.

## 2. Decisões de escopo já tomadas

| Tema | Decisão |
|---|---|
| Tipos de projeto | LT + estudos de leilão (pastas 001-2026 e 004-2026). HV, BESS e UTE ficam fora da primeira versão. |
| Casos de uso | Analisar documentos, consultar propostas passadas, montar e revisar proposta, apoiar o orçamento, comparar cotações de fornecedores. |
| Fontes analisadas | Propostas, documentos de clientes, engenharia, fornecedores e documentos ANEEL (workflow, passo 2). |
| Base histórica | Seleção de propostas-referência escolhidas pela equipe (não a pasta inteira). |
| Persistência | Os dados analisados ficam em banco de dados e não são reanalisados a cada uso (workflow, passo 2). |
| Usuários | Orçamentistas, no máximo 5 ao mesmo tempo. |
| Stack | Backend: NestJS (TypeScript), reaproveitando a biblioteca de extração do painel atual. Frontend: Angular com TypeScript. Banco: PostgreSQL com pgvector. Tarefas longas em fila no próprio banco, com processo trabalhador. |
| Ambiente | Desenvolvimento em Docker. Hospedagem, acesso e política de nuvem ficam adiados. |
| Piloto | Três oportunidades completas: Engie Asa Branca (2026-050), Lote 4 e Lote 02 Axia (004-2026). Inclui planilhas de custo (seção 3.1), documentos do cliente, cotações e propostas entregues. |
| Modelo de linguagem | Liberado o uso de serviço em nuvem com dados reais de preço na fase de desenvolvimento. Provedores: Anthropic, Gemini e um terceiro a definir, escolhidos por tarefa em configuração. |
| LangChain | Usado só na camada de modelos (interface única, saída estruturada, busca vetorial no pgvector), atrás de um serviço próprio do backend. |
| Embeddings | Modelo do Gemini. Trocar de modelo exige reindexar toda a base. |
| Rastreamento das chamadas | Registro local no banco; sem LangSmith nem outro serviço externo. |
| Abas oficiais do "Calculo LT" | Lista fornecida pelo solicitante (seção 3.2). |
| Templates | Proposta Técnica e Proposta Comercial em `C:\Users\wilerson.rufino\Desktop\DEV\RAG\templates`. |
| Interface | Conforme o protótipo em `Prototipagem/`: páginas Projeto, Dashboard, Cotações e Consulta, painel de origem e sistema de design Broadsheet. |
| Proposta já existente | O agente apenas analisa e cria a página e o dashboard; não altera a proposta. |
| Página do projeto | Seções da seção 5 consideradas completas para a primeira versão. |
| Dashboard | Indicadores obrigatórios definidos (seção 5). |
| Arquivos DWG | Fora da análise; ficam registrados apenas no inventário (nome e pasta). |
| Clima | API Open-Meteo; 5 anos de histórico; variáveis: chuva e vento. Descargas atmosféricas fora do escopo. A princípio no plano gratuito (ver ressalva na seção 10). |
| Peso das torres | Fonte oficial: aba `Torres`. |
| Abas adicionais | `RT`, `HT`, `DT`, `BDI` e `K` entram na lista oficial; `DesEquipos` deve ser lida. |
| Indicadores financeiros | Margem bruta da aba `BDI`, BDI, impostos e fluxo de caixa. Margem-alvo lida da planilha; na falta dela, 16%. |
| Base `base.json` | Usada uma única vez, para a carga inicial dos dados; depois descartada. O bloco `fin` é ignorado. |
| Axia Lote 02 | Arquivo vigente: `Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm`. |
| KPIs de atividade | Produção por equipe = quantidade ÷ (equipes × meses). O avanço financeiro (`fin`) não é usado. |
| Diferença em relação ao painel atual | Confirmada: margem, fundações por torre, peso das torres e KPI de produção terão valores diferentes dos do `lt-ofertas-dashboard`. |
| Regra de dados | A proibição de servidor e de envio a serviços externos do painel atual não se aplica a este projeto. |
| Fundações por torre | Só fundações, sem acessos nem limpeza de faixa. |
| Histograma | Em quantidade de pessoas e de equipamentos por mês; sem conversão para horas. Origem: abas `H1` a `H5`. |
| Extensão da linha | Fonte oficial: aba `R{n}`; `Datos` para conferência (revisão de 28/11/2026, substitui a decisão anterior pela aba `Datos`). |
| Planilha de preços e cronograma | Seguem o modelo do cliente em cada RFP. |
| Arquivos gerados | Gravados nas pastas de destino escolhidas pelo usuário. |
| Ranking de cotações | Por material, com total por fornecedor (confirmado). |
| Uso simultâneo | No máximo 5 orçamentistas. |
| Cotações | Chegam em PDF; o ranking considera preço, impostos e frete. |
| Fichas FI.ELN.GEN-06.06 | Preenchidas pelo agente. |
| Resultado das ofertas | Lido do arquivo "FI.BRA.GER-06.01B - CONTROLE DE OFERTAS". |
| Idioma | Português, com opção de tradução para espanhol. |

## 3. Retrato da base atual

- 40 oportunidades em 2026, das quais 17 são de LT. Clientes de LT: ISA Energia, Axia Energia, Celeo, Engie, Voltalia e Copel.
- Estrutura padrão por oportunidade: `1 Documentos do Cliente`, `2 Estudo de Custo`, `3 Cotações`, `4 Documentos da Proposta`, `5 Proposta Entregue`, `6 Ficha de Projeto`, `7 Contrato`, `8 Referências`.
- Os estudos de leilão têm estrutura própria: Caderno e Tabela, ANEEL, Engenharia, Estudo de Custo, Fundiário, Meio Ambiente, Topografia e Sondagem, Cotações e Contratos, Propostas, MOU, Cronograma, Características das LTs, Estudos CELEO, Reuniões, Visitas.
- Maturidade desigual: cerca de 20 oportunidades contêm apenas os três formulários da Ficha de Projeto. As LT com mais conteúdo são 2026-027, 2026-029, 2026-028, 2026-018, 2026-050 e 2026-024.

### Tipos de documento

| Categoria | Exemplos encontrados | Formato | Tratamento necessário |
|---|---|---|---|
| Edital / RFP | Termo de Referência, especificações técnicas, matriz de risco, diretriz de subcontratação, guia de mobilização, lista de materiais | PDF, ZIP | Extração de texto; descompactar ZIP; OCR se houver páginas digitalizadas |
| Contrato | Minuta de contrato, EPC, anexos | PDF, DOCX, ZIP | Texto, com segmentação por cláusula |
| Planilha de preços do cliente | "RFP_Planilha de Preço", "Anexo IX – Planilha de Preços", ConstruISA, CGC | XLSX, XLSM | Extração estruturada (itens, unidades, quantidades) |
| Estudo de custo interno | "Calculo LT – … .xlsm" (com/sem REIDI), orçamento de produção, composição de equipes, comparativas | XLSM de ~36 MB | Extração estruturada de abas e células-chave; não indexável como texto |
| Proposta | Proposta Técnica (PT), Proposta Comercial (PC), cronograma, histograma | DOCX, PDF, MPP, XLSX | Texto por seção; cronograma lido do PDF |
| Gestão interna | FI.ELN.GEN-06.06 A/B/C (avaliação de oportunidade, análise de riscos) | DOCX, em espanhol | Texto; busca bilíngue PT/ES |
| Engenharia e campo | Desenhos, traçados, relatório e fotos de visita técnica, progressivas | DWG, KMZ/KML, JPEG, PDF, XLSX | Extrair dados da linha (traçado, extensão, estruturas) de KMZ, planilhas e PDFs; DWG fora da análise (só inventário) |
| Fornecedores | Cotações enviadas e recebidas (pasta 3) | a confirmar | Extração estruturada de itens, preços e condições |
| ANEEL | Pasta `2 - ANEEL` dos estudos de leilão | a confirmar | Texto; extração das características do lote |

### 3.1 Planilhas-piloto

Os três arquivos indicados foram localizados nas pastas informadas (conferidos por nome; ainda não abertos).

| Piloto | Arquivo | Tamanho | Observação |
|---|---|---|---|
| Engie — Asa Branca (2026-050) | `Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm` | 39 MB | A pasta tem outras 16 versões (R0 a R2.v03, variantes Adm., Global e Unitário) |
| Lote 4 (004-2026) | `Lote 4   (V08d 29.10.2026) - 5+2 (opción final) - CIERRE.xlsm` | 43 MB | Existe uma variante "SIN ANTICIPO" na mesma pasta |
| Axia — Lote 02 (004-2026) | `Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm` | 46 MB | Pasta "Escala 6 x 1"; existe uma variante "R2 - DESC" |

Consequência: como cada pasta guarda muitas versões da mesma planilha, o sistema não deve deduzir qual é a oficial. O orçamentista indica o arquivo vigente de cada oportunidade e o banco registra essa escolha.

### 3.2 Abas oficiais do "Calculo LT"

Lista fornecida pelo solicitante. O agrupamento abaixo foi conferido nas planilhas-piloto.

| Grupo | Abas |
|---|---|
| Dados gerais e condições | Info&Cond, Datos, Impuestos |
| Equipes | Equipos, DesEquipos |
| Bases de dados | DB_CAL, DB_CGA, DB_OPGW, DB_CTI, DB_TOR, DB_AIS, DB_FUN, DB_MO, DB_EQ, DB_FI |
| Engenharia e materiais | Condutores, CG, Torres, Cadenas, Amortiguacion, Sinalizacion, Tierras, Materiales |
| Quantidades e preços | Cantidades, Precios, Insumos |
| Obra | Travessias, Limpieza, Accesos, Suelos, Fundaciones, Canteiros, Indirectos, Precip |
| Séries de 1 a 5 (abas individuais: CR1, CR2, CR3, CR4, CR5 e assim por diante) | CR1–CR5, S1–S5, H1–H5, Risk1–Risk5, R1–R5, D1–D5 |

São 30 abas nas séries de 1 a 5, todas parte da referência oficial. Cada número corresponde a uma linha de transmissão ou trecho do projeto: CR = cronograma de serviços, S = total de serviços, H = histograma de pessoal, Risk = análise de riscos, R = resumo de custos e vendas, D = cronograma de desembolsos. Os totais ficam em `RT`, `HT` e `DT`, fora da lista original. Detalhes em `mapeamento-calculo-lt.md`. As abas estão em espanhol, o que reforça a necessidade de busca bilíngue.

### 3.3 Templates e controle de ofertas

Pasta `C:\Users\wilerson.rufino\Desktop\DEV\RAG\templates`, conteúdo:

- `20XX-XXX-LT-CLIENTE-PROJETO-PT-R0.docx` — template da Proposta Técnica.
- `20XX-XXX-LT-CLIENTE-PROJETO-PC-R0.docx` — template da Proposta Comercial.
- `FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx` — controle de ofertas, fonte do resultado (ganha/perdida).

Não há na pasta template de planilha de preços, cronograma ou histograma.

## 4. Workflow de operação

Sequência sugerida pelo solicitante, com o que o agente faz em cada passo.

| # | Quem | Ação | Resultado |
|---|---|---|---|
| 1 | Usuário | Informa a pasta das propostas | Pasta raiz registrada |
| 2 | Agente | Verifica se os dados já foram analisados; se não, analisa propostas, documentos de clientes, engenharia, fornecedores e ANEEL | Dados salvos no banco de dados; só arquivos novos ou alterados são processados |
| 3 | Usuário | Informa qual proposta deve ser analisada | Proposta selecionada |
| 4 | Agente | Carrega a página exclusiva do projeto | Página com informações gerais da linha, engenharia, escopo dos serviços, histórico climático da região etc. |
| 5 | Usuário | Pede ao agente para verificar a proposta | — |
| 6 | Agente | Verifica se já existe proposta criada. Se existe, apenas a analisa e cria a página e o dashboard. Se não, pede o template ao usuário e monta a proposta com as informações disponíveis | Proposta analisada ou montada; página atualizada com o que foi inserido no template e com as pendências |
| 7 | Usuário | Indica arquivos com informações complementares (opcional) | Novos arquivos analisados e salvos |
| 8 | Agente | Revisa a proposta com base nas novas informações | Nova revisão da proposta; pendências atualizadas |
| 9 | Página | Traz um link para o dashboard-resumo da proposta | Dashboard acessível a partir da página |
| 10 | Agente | Analisa as propostas de fornecedores | Ranking das mais baratas por fornecedor e por material |

Os passos 7 e 8 repetem-se até a proposta ficar sem pendências.

**Ajuste de 03/12/2026 (add-proposal-documents), para evitar análise de documentos desnecessários:** o passo 2 passa a inventariar todos os arquivos, mas só analisa os documentos anexados à proposta. O fluxo fica:

1. indicar a planilha da proposta (a vigente) ou, sem planilha de custo na pasta, uma planilha-modelo;
2. entrar na página da proposta (página do projeto);
3. anexar os documentos que compõem ou vão compor a proposta (engenharia, documentos do cliente etc.), escolhidos entre os arquivos já inventariados da oportunidade, sem cópia;
4. o sistema informa, por documento, se ele já foi analisado (inclusive com o mesmo conteúdo de outro já analisado), se entrou na fila, se está fora da análise ou só na nuvem;
5. os demais processos continuam os mesmos.

O passo 6 ganha a escolha da planilha-modelo quando não há planilha de custo, e o passo 7 (arquivos complementares) passa a ser o anexo. As análises feitas antes do ajuste foram preservadas: os arquivos já analisados viraram documentos anexados.

### Pontos do workflow que precisam de definição

- **Passo 2, "já analisado" (definido):** arquivo com mesmo caminho, tamanho e data de modificação não é reprocessado; arquivo alterado gera nova versão do registro. Desde 03/12/2026 só os documentos anexados à proposta são analisados; um anexo com o mesmo conteúdo (hash) de documento já analisado na oportunidade não é extraído de novo.
- **Passo 2, arquivo vigente:** com várias versões da planilha de custo na mesma pasta, o orçamentista indica qual é a oficial (seção 3.1).
- **Passo 6, proposta existente (definido):** o agente só analisa e cria a página e o dashboard.
- **Passo 6, template (definido em parte):** há templates de Proposta Técnica e Proposta Comercial; planilha de preços, cronograma e histograma não têm template.
- **Passo 8:** a revisão gera novo arquivo (R1, R2…) em vez de sobrescrever; onde ele é salvo?
- **Passo 4, histórico climático (definido em parte):** API gratuita, com chuva e vento; exige a localização da LT, obtida do KMZ ou dos municípios atravessados. A fonte ainda precisa ser escolhida (seção 10).
- **Passo 10 (definido em parte):** cotações em PDF; ranking por preço, impostos e frete. "Por fornecedor e material" entendido como ranking por material e total por fornecedor (a confirmar).

## 5. Componentes da solução

**Banco de dados.** Entidades mínimas: oportunidade, documento (caminho, tipo, remessa, revisão, data de modificação, situação da análise), dados extraídos (campo, valor, arquivo e trecho de origem), proposta e suas revisões, pendência, fornecedor, cotação e item de cotação.

**Página do projeto** (uma por oportunidade):
- Informações gerais: cliente, empreendimento, tensão, extensão, circuitos, municípios e estados, datas do processo.
- Engenharia: tipos e quantidades de estruturas, fundações, cabos condutores e para-raios/OPGW, traçado, travessias, solo e topografia.
- Escopo dos serviços: o que está incluído, excluído e fornecido pelo cliente.
- Condições comerciais e contratuais: prazos, marcos, medição e pagamento, garantias, multas, riscos.
- Histórico climático da região: chuva e vento mensais e meses críticos para a obra.
- Situação da proposta: revisão atual, campos preenchidos no template, pendências.
- Documentos-fonte e remessas recebidas.
- Link para o dashboard.

Cada informação mostra o arquivo de origem; campos sem fonte aparecem como pendentes.

**Dashboard-resumo da proposta.** Indicadores obrigatórios, definidos pelo solicitante:

| Grupo | Indicador | Visão |
|---|---|---|
| Financeiro | Indicadores financeiros do projeto | a detalhar |
| Projeto | Preço do projeto por km | Venda e custo |
| Serviços preliminares | Preço por km | Venda e custo |
| Fundações | Preço por torre | Venda e custo |
| Montagem | Preço por tonelada | Venda e custo |
| Lançamento de cabos | Preço por km | Venda e custo |
| Produção | KPIs das principais atividades: fundações, montagem, lançamento e grampeação de cabos | a detalhar |
| Canteiros | Custo e venda de canteiros | Venda e custo |
| Recursos | Homem-hora e máquina-hora, em histograma mensal | Mensal |

Entendi "venda e custo" como aplicável a todos os indicadores unitários; a confirmar. A origem de cada indicador (aba e rótulo) está na seção 4 de `mapeamento-calculo-lt.md`.

**Fichas FI.ELN.GEN-06.06 A/B/C.** O agente preenche a avaliação de oportunidade e as análises de riscos com os dados do banco, em espanhol (idioma dos formulários), deixando marcados os campos sem fonte.

**Controle de ofertas.** A planilha FI.BRA.GER-06.01B é lida para associar a cada oportunidade a sua situação e o seu resultado.

**Montagem da proposta.** Preenchimento do template indicado pelo usuário, com registro, campo a campo, da fonte usada e do que ficou pendente.

**Análise de fornecedores.** Extração das cotações recebidas, mapa comparativo por material, ranking do mais barato ao mais caro e total por fornecedor, com destaque para itens não cotados e diferenças de condição (impostos, frete, prazo, validade).

## 6. Requisitos funcionais

| ID | Requisito | Passo | Prioridade |
|---|---|---|---|
| RF01 | Receber a pasta raiz e inventariar as oportunidades | 1 | Alta |
| RF02 | Detectar o que já foi analisado e processar só arquivos novos ou alterados | 2 | Alta |
| RF03 | Ingerir PDF, DOCX, XLSX/XLSM, ZIP e KMZ, preservando a pasta de origem como metadado | 2 | Alta |
| RF04 | Classificar cada documento: cliente, engenharia, fornecedor, ANEEL, proposta, custo, contrato | 2 | Alta |
| RF05 | Salvar no banco os dados extraídos com arquivo e trecho de origem | 2 | Alta |
| RF06 | Metadados por documento: oportunidade, cliente, tipo, data da remessa, revisão, se foi entregue | 2 | Alta |
| RF07 | Controle de revisão: usar por padrão a versão vigente e identificar a revisão em toda citação | 2 | Alta |
| RF08 | Eliminar duplicidade entre as pastas 4 e 5; "Proposta Entregue" é a fonte oficial | 2 | Alta |
| RF09 | Extração estruturada das planilhas de custo e de preços | 2 | Alta |
| RF10 | Gerar e carregar a página exclusiva da oportunidade com as seções da seção 5 | 3–4 | Alta |
| RF11 | Obter o histórico de chuva e vento da região da LT em API gratuita e citá-la | 4 | Média |
| RF12 | Verificar se já existe proposta; se não, solicitar o template ao usuário | 5–6 | Alta |
| RF13 | Montar a proposta no template com as informações disponíveis | 6 | Alta |
| RF14 | Registrar na página o que foi inserido no template e a lista de pendências | 6 | Alta |
| RF15 | Receber arquivos complementares e incorporá-los ao banco | 7 | Alta |
| RF16 | Revisar a proposta com as novas informações, gerando nova revisão e lista do que mudou | 8 | Alta |
| RF17 | Dashboard-resumo por proposta, com link na página | 9 | Média |
| RF18 | Extrair cotações de fornecedores e gerar ranking por material e por fornecedor | 10 | Alta |
| RF19 | Gerar matriz de exigências e matriz de riscos a partir do RFP | 4 | Alta |
| RF20 | Comparar duas remessas de documentos do cliente e listar alterações | 7–8 | Média |
| RF21 | Consultar propostas passadas (preços, premissas, produtividades, exclusões) | — | Média |
| RF22 | Sugerir referências de preço e produtividade de projetos semelhantes para o orçamento | — | Média |
| RF23 | Toda resposta e todo campo preenchido citam a fonte; sem fonte, o agente declara a lacuna em vez de estimar | todos | Alta |
| RF24 | Busca bilíngue português/espanhol | — | Média |
| RF25 | Tratar os estudos de leilão com taxonomia própria (ANEEL, fundiário, meio ambiente, topografia) | 2 | Média |
| RF26 | Ler o Controle de Ofertas (FI.BRA.GER-06.01B) e registrar situação e resultado de cada oferta | 2 | Média |
| RF27 | Registrar, por oportunidade, qual arquivo de estudo de custo é o vigente, por indicação do orçamentista | 2 | Alta |
| RF28 | Ler as abas oficiais do "Calculo LT" (seção 3.2) e calcular os indicadores obrigatórios do dashboard, em venda e custo | 2, 9 | Alta |
| RF29 | Histograma mensal de homem-hora e máquina-hora no dashboard | 9 | Alta |
| RF30 | Preencher as fichas FI.ELN.GEN-06.06 A/B/C com os dados do banco | 6 | Média |
| RF31 | Ranking de cotações considerando preço, impostos e frete, a partir de PDFs | 10 | Alta |
| RF32 | Respostas em português, com opção de tradução para espanhol | todos | Média |
| RF33 | Quando já existe proposta, não alterá-la: apenas analisar e gerar página e dashboard | 6 | Alta |

O cálculo de custo permanece na planilha oficial, e a decisão de preço e a escolha do fornecedor, com a equipe.

## 7. Requisitos não funcionais

- **Confidencialidade:** preços, margens, estudos de custo e cotações de fornecedores são sensíveis; definir quem pode consultar o quê.
- **Rastreabilidade:** nenhum valor na página, no dashboard ou na proposta sem origem citada.
- **Persistência:** o banco, as páginas e os dashboards precisam sobreviver entre sessões e ser acessíveis a toda a equipe.
- **Volume:** só a oportunidade 2026-050 tem cerca de 10 GB (316 PDFs, 200 DWG). É necessária uma regra do que é analisado.
- **Atualização:** a base muda a cada remessa e revisão; a reanálise incremental do passo 2 deve ser rápida.
- **Acesso aos dados:** a pasta é um atalho do Google Drive; o processamento em massa a partir do computador do usuário não funcionou no primeiro teste, então é preciso definir a rota de ingestão (conector do Drive, cópia local ou exportação).
- **Qualidade:** conjunto de perguntas e de campos de teste com resposta conhecida, validado pela equipe, antes de liberar o uso.

## 8. Riscos e pontos de atenção

1. Misturar revisões ou clientes numa mesma resposta de preço.
2. Planilhas com macros e vínculos: valores extraídos podem estar desatualizados se a planilha não foi recalculada.
3. PDFs digitalizados sem texto (a confirmar ao abrir os arquivos).
4. Proposta montada automaticamente com campo preenchido por inferência: exigir fonte por campo e revisão humana antes da entrega.
5. Cotações em formatos muito diferentes (PDF, e-mail, planilha) e com condições não comparáveis: o ranking pode induzir a erro se impostos, frete e escopo não forem normalizados.
6. Dados de engenharia que só existam em DWG não entram na página, pois os DWG estão fora da análise; esses campos aparecem como pendentes.
7. Dado climático depende de estação próxima ao traçado; indicar a estação e a distância.
8. Propostas-referência desatualizadas em preço: exigir data-base e índice de reajuste como metadado.

## 9. Plataforma

**Decisão (v0.3):** o desenvolvimento será feito em Docker; hospedagem, acesso e política de nuvem ficam adiados. Isso corresponde à alternativa B da comparação abaixo, em versão de desenvolvimento.

Composição do ambiente Docker:

| Serviço | Função |
|---|---|
| Banco de dados | PostgreSQL com pgvector: dados estruturados (oportunidades, documentos, indicadores, cotações) e busca semântica dos textos |
| Ingestão | Lê as pastas, detecta arquivos novos ou alterados, extrai texto e as abas das planilhas |
| Agente / API | Consultas, montagem da proposta, preenchimento das fichas, ranking de cotações |
| Aplicação web | Angular: página do projeto e dashboard |

Dois pontos que o adiamento da infraestrutura não elimina:
- **Modelo de linguagem:** mesmo com tudo em Docker, o conteúdo dos documentos é enviado ao serviço do modelo. O solicitante liberou esse uso com dados reais de preço no desenvolvimento; a regra para produção será definida junto com a infraestrutura.
- **Acesso às pastas:** os contêineres precisam enxergar a pasta do Google Drive (`G:`) e a pasta de templates; planilhas de 39 a 46 MB com macros devem ser lidas em modo somente leitura.

### Comparação original (v0.2)

O workflow exige três coisas que pesam na escolha: banco de dados persistente, página e dashboard por proposta, e análise incremental de pastas grandes.

| Critério | A. Projeto do Claude com base curada | B. Solução própria (ingestão + banco relacional e vetorial + aplicação web) | C. Híbrida |
|---|---|---|---|
| O que é | Documentos-chave em texto no projeto RAG-OFERTAS | Pipeline e aplicação hospedados pela empresa | Agente no Claude; banco em arquivo (por exemplo SQLite) e páginas guardados numa pasta da equipe no Drive |
| Banco de dados (passo 2) | Não atende: só documentos de texto | Atende | Atende, com limites de uso simultâneo |
| Página e dashboard (passos 4 e 9) | Parcial: documento estático | Atende | Atende: páginas HTML geradas pelo agente |
| Planilhas de 36 MB | Não cabem como estão | Atende | Atende por extração |
| Volume de RFP (centenas de PDFs) | Limitado | Atende | Atende por oportunidade, com seleção |
| Vários usuários ao mesmo tempo | Sim, só leitura | Sim | Limitado |
| Prazo para começar | Curto | Longo | Médio |
| Manutenção | Curadoria manual | Equipe de TI/dados | Scripts e curadoria |

A recomendação de piloto com a alternativa C foi substituída pela decisão acima.

## 10. Perguntas em aberto

Respondidas na v0.3 e movidas para a seção 2: piloto, usuários, abas oficiais, templates, proposta existente, seções da página, indicadores do dashboard, clima, cotações, fichas, controle de ofertas e idioma.

Não há pendências de escopo abertas.

Ressalva registrada: o Open-Meteo será usado, a princípio, no plano gratuito. Os termos do serviço reservam esse plano a fins não comerciais e o limitam a 10.000 chamadas por dia. A decisão é da empresa; a fonte de clima fica configurável para permitir a troca de plano ou de API.

## 11. Próximos passos

1. Instalar a CLI do OpenSpec e rodar `openspec validate --all` (ver `README.md`).
3. Revisar o `design.md` da mudança `add-foundation-and-inventory` (stack e montagem das pastas no Docker).
4. Implementar as mudanças na ordem de `roteiro-de-mudancas.md`.
5. Inventariar os demais documentos das três oportunidades-piloto (cliente, cotações, propostas entregues); faz parte da mudança `add-document-ingestion`.
