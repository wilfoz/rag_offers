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

Recomendação: trocar os marcadores por nomes (por exemplo `{{cliente}}`) numa cópia do template. Isso é uma decisão da equipe de ofertas.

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
