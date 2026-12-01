# Mapeamento dos templates de proposta e do Controle de Ofertas

**Data:** 26/11/2026 · Arquivos na pasta `templates/` do projeto (até 26/11 ficavam na raiz).

## 1. Template da Proposta Técnica

`20XX-XXX-LT-CLIENTE-PROJETO-PT-R0.docx` — 199 parágrafos, 2 tabelas.

Estrutura:

1. Introdução
2. Escopo
3. Escopo Detalhado – Linha de Transmissão
   - Características das Linhas de Transmissão
   - Engenharia (Projeto Básico e Estudos Sistêmicos; Projeto Executivo)
   - Traçado, topografia e geotecnia
   - Obra Civil e Acessos
   - Desmatamento e limpeza da faixa de serviço/servidão
   - Montagem Eletromecânica
   - Lançamento de Cabos
   - Comissionamento
4. Geral (Segurança e Saúde do Trabalho; Meio ambiente; Fundiário; Construção geral; Contratação de Mão de Obra Local; Canteiro de obras; Supervisão de obra; Documentação do empreendimento)
5. Garantia Técnica
6. Declarações
7. Outras Considerações/Exclusões (Considerações; Exclusões)

Campos a preencher:

| Campo | Onde aparece | Fonte prevista |
|---|---|---|
| Número da proposta `20XX-XXX-LT-XXXXXX-PT-R0` | Carta de apresentação e cabeçalho | Código da oportunidade e revisão |
| Data "XX de XXXX de 2026" | Carta | Data de emissão |
| Destinatário e referência "Ref.: XXXXX – Projeto XXXXX" | Carta | Documentos do cliente |
| Projeto, estado e município | Introdução | Documentos do cliente; `Datos` |
| Nome da LT | Escopo | `Datos` |
| Tabela "Características das Linhas" (13 linhas) | Seção 3 | Ver abaixo |

Tabela de características e origem na planilha de custo:

| Linha da tabela | Aba de origem |
|---|---|
| Extensão aproximada | `Datos` / `R{n}` |
| Tipo de circuito | `Datos` / `R{n}` |
| Tipo(s) de cabo(s) condutor(es), total de fases, cabos por fase, tipo de feixe | `Conductores` / `R{n}` |
| Cabo para-raios de aço e alumínio; cabo para-raios de fibra | `CG` |
| Tipo de isolador(es); cadeias de suspensão e de ancoragem | `Cadenas` |
| Tipo de estrutura(s) metálica(s) | `Torres` |

O template traz valores de exemplo nessa tabela (por exemplo "AAAC 650 Liga 1120"). Eles devem ser sempre substituídos ou marcados como pendentes; nunca mantidos.

## 2. Template da Proposta Comercial

`20XX-XXX-LT-CLIENTE-PROJETO-PC-R0.docx` — 141 parágrafos, 2 tabelas.

Seções: Data Base; Reajuste; Impostos; Faturamento Direto; Garantias e Seguros; Condições contratuais relevantes.

| Campo | Fonte prevista |
|---|---|
| Número da proposta `20XX-XXX-XXX-XXXXXXX-PC-R0` e referência à PT | Código da oportunidade e revisão |
| Data, destinatário, referência | Documentos do cliente |
| Tipo de escopo (o texto lista "Rede de Média Tensão / BOP Civil / BOP Elétrico / Subestações / Linha de Transmissão") | Manter só o aplicável |
| Tabela de preços: Escopo × Valores com REIDI × Valores sem REIDI | `RT` das planilhas com e sem REIDI |
| Data base, reajuste, impostos, faturamento direto, garantias | `Info&Cond`, `K`, `Impuestos`; minuta de contrato |

Atenção: a tabela de preços pede valores com e sem REIDI. Cada valor vem de uma planilha diferente; o sistema precisa saber qual arquivo é a versão com REIDI e qual é a sem REIDI.

## 3. Marcadores

Os dois templates usam sequências de "X" (`XXXX`, `20XX-XXX-…`) como marcador, sem nomes de campo. Isso tem duas consequências:

- o preenchimento precisa de um mapa de campos por posição no documento (parágrafo ou célula), mantido junto com o template;
- após o preenchimento, qualquer "XX" restante no documento é uma pendência a listar.

Decisão do orçamentista (01/12/2026): os originais não mudam; uma cópia de cada template, com marcadores nomeados, fica em `templates/marcadores/`. As cópias são geradas por `npm run mark-templates -w backend` a partir da lista de substituições em `backend/src/modules/proposal-assembly/domain/template-marks.ts` (texto do original → marcador). O comando não sobrescreve uma cópia existente, que pode ter edições da equipe, salvo com `--force`. A equipe pode editar as cópias no Word; um marcador quebrado aparece como pendência na montagem.

### Mapa de campos

Declarado em `backend/src/modules/proposal-assembly/domain/field-map.ts`. Campo sem valor recebe `[PENDENTE: rótulo]`, destacado em amarelo; o valor de exemplo do template nunca fica.

| Marcador | Documento | Fonte |
|---|---|---|
| `{{revision}}`, `{{issue_date}}`, `{{issue_date_long}}` | PT e PC | Revisão gerada e data de emissão da minuta |
| `{{document_number}}`, `{{proposal_number_pt}}`, `{{proposal_number_pc}}`, `{{opportunity_code}}` | PT e PC | Nome da pasta da oportunidade e revisão |
| `{{client}}`, `{{recipient}}`, `{{project}}`, `{{states}}`, `{{municipalities}}` | PT e PC | Campos da página do projeto (Controle de Ofertas, pasta ou documentos do cliente), com a fonte deles |
| `{{price_base_date}}` | PC | Campo "data-base de preços" da página do projeto |
| `{{reference}}`, `{{elaborated_by}}`, `{{project_description}}` | PT e PC | Sem fonte na base: preenchimento manual |
| `{{lines_list}}`, `{{line_name}}` | PT | Aba `Datos` |
| `{{line_length}}` | PT | Extensão da linha (`R{n}`, `Datos` para conferência) |
| `{{circuit_type}}`, `{{phases}}` | PT | Nº de circuitos em `R{n}` (fases = 3 × circuitos) |
| `{{conductor}}`, `{{cables_per_phase}}`, `{{bundle}}` | PT | Aba `Condutores` |
| `{{shield_wire}}`, `{{opgw}}` | PT | Cabos com extensão na aba `CG` |
| `{{insulator}}`, `{{suspension_strings}}`, `{{dead_end_strings}}` | PT | Aba `Cadenas` |
| `{{structures}}` | PT | Estaiadas e autoportantes na aba `Torres` |
| `{{price_line_name}}`, `{{price_with_reidi}}`, `{{price_without_reidi}}` | PC | "TOTAL EPC" de `R{n}`, venda, das planilhas com e sem REIDI |
| `{{total_with_reidi}}`, `{{total_without_reidi}}` | PC | "TOTAL EPC" de `RT`, venda, das planilhas com e sem REIDI |

A tabela de características da PT é repetida para cada linha de transmissão; na tabela de preços da PC, a linha "LT" é repetida por linha, seguida do TOTAL.

## 4. Controle de Ofertas

`FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx` — 11 abas.

A aba de trabalho é `PROGRAMACIÓN`: cabeçalho na linha 8, dados a partir da linha 9, 2.330 registros de 2017 a 2026 (334 de 2026). O cabeçalho se repete na linha 13; a contagem anterior, de 2.331, incluía essa linha.

| Coluna | Conteúdo |
|---|---|
| ANO, CODIGO | Chave da oportunidade. Ano 2026 e código 50 correspondem à pasta `2026-050` |
| AREA LIDER | LT, SE, SE/LT, BS, HE, TE, O&M etc. |
| CLIENTE, PROYECTO | Identificação |
| FECHA DE ENTREGA | Data de entrega da revisão |
| VALOR ESTIMADO, OBSERVACIÓN | Texto livre; contém valores por trecho |
| STATUS | Situação da revisão |
| FILTRO | 1 para a revisão vigente, 0 para as anteriores |
| Blocos por área (SGE-SE, SGE-RMT, SGGR-LT…) | Valor em R$, valor em euro, comitê e notas C, M, I, B |

Pontos de atenção:

- **Uma oportunidade tem várias linhas**, uma por revisão entregue. A 2026-050 tem seis; a última está como "PRESENTADA CONTRATADA".
- **Situações usadas:** PRESENTADA CONTRATADA, PRESENTADA EN NEGOCIACIÓN, PRESENTADA ESPERANDO RESOLUCIÓN, PRESENTADA SIN RESPUESTA, PRESENTADA REVISION ANTIGUA, PRESENTADA ULTIMA REVISION DEL AÑO, DENEGADA, ELABORACIÓN, OPORTUNIDAD DE NEGOCIO, DESCARTADA, DESESTIMADA, PROYECTO PARALIZADO, ANULADA.
- **Resultado** (decidido em 28/11/2026): ganha = PRESENTADA CONTRATADA; perdida = DENEGADA; encerrada = DESESTIMADA, DESCARTADA, ANULADA e PROYECTO PARALIZADO; em andamento = as demais.
- **Os estudos de leilão usam outra numeração de pasta** (`001-2026`, `004-2026`). No controle, cada lote e cliente tem código próprio (`004-2026/Lote 04` é o 2026-110 da CELEO). Decidido em 28/11/2026: o lote liga aos registros do ano do leilão cujo PROYECTO cita "Leilão NNN/AAAA" e o número do lote; com cliente na subpasta ("Lote 02 (AXIA)"), o CLIENTE precisa bater. Mais de um código candidato fica como ambíguo.
- **Códigos compostos** ("70-2", "26A", "3-SE"): 121 registros. Decidido: ligam pela pasta do número base, com o código preservado; "XXX" não liga.
- **Mesmo ano, código e data:** 44 grupos de revisões distintas entregues no mesmo dia. A chave da importação inclui a ordem do registro no grupo.
- **Mais de um `FILTRO` = 1:** 122 oportunidades. Vale o registro mais recente, e a duplicidade é informada.
- O nome do arquivo traz a data; o sistema deve aceitar versões novas do arquivo.

Outras abas (contratações por ano, apresentações mensais, gráficos) são derivadas e não precisam ser importadas na primeira versão.

## 5. Conferência da montagem com a proposta entregue (01/12/2026)

Minuta montada pelo comando de conferência (`npm run assemble-proposal -w backend -- --opportunity 2`) para a ENGIE Asa Branca, com a planilha vigente indicada, e comparada com a PT-R1 (16/04/2026) e a PC-R2 (30/04/2026) entregues; são as últimas revisões com texto extraído (as PT-R2, PT-R3 e PC-R5 em PDF não têm camada de texto). Resultado: 61 de 69 campos com fonte; a planilha de preços do cliente (Anexo XII) recebeu as 12 células sugeridas e confirmadas em teste.

| Item | Minuta | Entregue | Leitura |
|---|---|---|---|
| Total com REIDI | R$ [valor omitido] | R$ [valor omitido] | Confere |
| Preço por trecho | Três linhas, como na planilha (Trecho 1, Trecho 2, João Neiva 2 – Viana 2) | Duas linhas: os trechos 1 e 2 somados como uma LT; R$ [valor omitido] passados de João Neiva – Viana para Medeiros Neto – João Neiva | A redistribuição foi decisão da equipe após a planilha; a minuta segue a planilha |
| Extensão | 101,4 km + 172,8 km; 75,4 km | 274,190 km; 75,433 km | Confere (soma dos trechos); a entrega usa três casas |
| Condutor | AAAC 829 Liga 1120; AAAC 838 Liga 1120 | CAL 828,1 Liga 1120; CAL 838 Liga 1120 | Nome da aba `Condutores`; a equipe usa a nomenclatura CAL |
| Tipo de feixe | Sêxtuplo (6 cabos por fase) | Expandido | A planilha não informa o arranjo do feixe |
| Para-raios | Nomes completos da aba `CG` | Dotterel 176,9 – EAR 3/8" | Mesmos cabos, texto resumido na entrega |
| Isoladores e cadeias | Nomes das cadeias da aba `Cadenas` | "Polimérico 160, 210, 240 kN"; "Simples tipos I, V e J"; "Quadrupla" | Mesmo conteúdo, texto resumido na entrega |
| Estruturas | Estaiada e Autoportante | Crossrope e Autoportante | A aba `Torres` conta a cross-rope como estaiada |
| Data-base | fevereiro de 2026 (documentos do cliente) | abril de 2026 | A equipe atualizou a data-base na revisão |

Os textos da tabela de características saem da planilha como estão; a equipe resume e ajusta a nomenclatura na revisão da minuta. Nenhum original foi alterado: os templates originais não mudaram no git, o Anexo XII confere com o hash do inventário e as pastas de propostas e de templates são montadas somente leitura.

## 6. Fichas FI.ELN.GEN-06.06 (add-opportunity-forms)

Fichas em branco em `templates/fichas/`: 06.06A Rev.01 e 06.06C Rev.03, copiadas da pasta da Lote 04 (o mesmo texto da cópia da ENGIE). A 06.06B Rev.03 em branco não está nas pastas das pilotos: a cópia com o nome genérico na pasta da Lote 04 está preenchida com dados da ENGIE Asa Branca; a equipe fornece a ficha em branco.

O preenchimento localiza cada campo pelo rótulo em espanhol (mapa em `backend/src/modules/opportunity-forms/domain/form-map.ts`); todos os rótulos do mapa foram encontrados na A e na C em branco e na B preenchida da ENGIE. Campos de julgamento (tipo de processo, relação com o cliente, compliance, sócio, competência, equipe, assinaturas, nível de risco) ficam com o texto-guia do formulário.

Conferência na ENGIE (01/12/2026), comparando a A e a C geradas com a B preenchida pela equipe (a equipe não preencheu a A nem a C):

| Item | Gerado | Equipe (B) | Leitura |
|---|---|---|---|
| Nombre proyecto | LT 500kV Medeiros Neto II – João Neiva 2 CS, C2 - 274,190 km (página do projeto) | Leilão de Transmissão 001/2023 – Lote 5 (Projeto Asa Branca) | A equipe usa o nome do leilão |
| Cliente | ENGIE (Controle de Ofertas) | Engie Brasil Energia S.A. | Razão social é ajuste manual |
| País | Brasil (BA, ES) | Bahia (BA) e Espírito Santo (ES) | Confere |
| Fecha de entrada | 25/03/2026 (primeira remessa do cliente) | 06/04/2026 | A equipe considerou a remessa do RFP completo |
| Fecha de presentación | 07/05/2026 (revisão vigente no Controle de Ofertas) | 10/04/2026 | A B da equipe é da primeira entrega (R0) |
| Presupuesto aprox. | Texto do valor estimado no Controle de Ofertas, por trecho | [valor omitido] | Fontes diferentes; a equipe usou o orçamento informado pelo cliente |
| Riscos | 19 linhas propostas a partir de 297 riscos (RFP e Risk1 a Risk3) | 27 linhas preenchidas | Conteúdo coincide onde os dois tratam o tema (limite de responsabilidade de 100%, multa diária de 0,1% nos marcos, preço global, risco geotécnico com a contratada, reajuste pelo IPCA). Sem proposta: entrada em vigor, limite máximo de multas, avais, rescisão, disputas e limite do cliente, que a equipe tirou da minuta de contrato e não estão na matriz de riscos do RFP |

A 06.06C só é gerada com a oferta ganha no Controle de Ofertas (a ENGIE está ganha; o Lote 02, perdido, é recusado). Nenhum original foi alterado: as fichas em branco conferem com o hash das pastas e as pastas de propostas e de templates são montadas somente leitura.
