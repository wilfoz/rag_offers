# Mapeamento da base de KPIs (`BASE/base.json`)

**Data:** 26/11/2026 · **Arquivo:** `BASE/base.json`, gerado em 10/11/2026 a partir de `BRA-2026`, publicado por Wilerson A. Rufino. A pasta `BASE/historico` guarda cinco versões anteriores (5 a 10/11/2026).

A base já contém os KPIs que o dashboard precisa, para 78 ofertas. Este documento descreve a sua estrutura e a compara com a leitura direta das planilhas-piloto.

## 1. Conteúdo

| Bloco | Registros | Um registro por |
|---|---|---|
| `ofertas` | 78 | planilha de custo (oferta, lote ou cliente do lote) |
| `linhas` | 133 | linha de transmissão ou trecho |
| `histogramas` | 78 | oferta |
| `producao` | 124 | linha de transmissão ou trecho |
| `solos` | 95 | linha de transmissão ou trecho |

Cobertura: 53 ofertas de LT, 16 de HV e 9 de BESS; anos 2024, 2025 e 2026; 69 de LT nova e 9 de manutenção ou reforço. Dez ofertas estão marcadas como "Planilha com erro de cálculo (valores incompletos)".

A chave (`key`) é o caminho da oportunidade mais o nome normalizado da planilha, por exemplo `2026-050 - LT - ENGIE - Asa Branca|calculo lt engie asa branca 2026 050`.

## 2. Bloco `ofertas`: indicadores financeiros

Os significados abaixo foram deduzidos comparando a oferta 2026-050 com a planilha `R2.v04`; todos os valores conferem.

| Campo | Significado | Origem na planilha | 2026-050 |
|---|---|---|---|
| `v` | Venda do contrato | `BDI` "Venta contrato" | [valor omitido] |
| `c` | Custo total do projeto | `BDI` "Coste TOTAL PROYECTO" | [valor omitido] |
| `epc` | Custo EPC com impostos | `RT` "TOTAL EPC", coluna L | [valor omitido] |
| `sup` | Suprimentos | `RT` "SUBTOTAL SUMINISTROS", coluna L | [valor omitido] |
| `serv` | Serviços | `RT` "SUBTOTAL SERVICIOS" | [valor omitido] |
| `ind` | Indiretos | `RT` "DIRECCION DE OBRA" + "PATIOS Y ALMACENES" | [valor omitido] |
| `exe` | Execução | `RT` "OBRA CIVIL" + "MONTAJE TORRES" + "TENDIDO" | [valor omitido] |
| `mg` | Margem | (venda − custo total) ÷ venda | [x]% |
| `bdi` | BDI final | `BDI` "BDI Final" | [x]% |
| `k` | Coeficiente de venda | `K` "Coeficiente venta F.D.", resumo | 1,404 |
| `cont` | Contingência | `K` "CONTINGENCIAS", resumo | [x]% |
| `alvo` | Margem-alvo | `K` "MARGEN ESPAÑA", resumo | [x]% |
| `km`, `torres`, `ton`, `meses`, `kv` | Dados físicos | `RT`, `Resumen`, `Datos` | 349,62 km; 720; 12.269,9 t |
| `rev`, `nrev` | Revisão e número de revisões | nome do arquivo | 2; 3 |
| `reidi` | REIDI | `Info&Cond` | SI |
| `dt`, `dt0`, `dtsrc` | Data da oferta, data inicial e origem da data | pasta `5 - Proposta Entregue` ou arquivo | 07/05/2026 |
| `arq`, `caminho`, `mtime` | Arquivo de origem e data de modificação | — | `…R2.v04.xlsm` |
| `ok`, `st` | Situação da leitura | — | OK |
| `cod`, `org`, `tg`, `tipo`, `cli`, `proj`, `lt`, `nat` | Identificação e natureza | pasta e planilha | — |

A margem de `mg` ([x]%) é a margem sobre o custo total do projeto, já com a estrutura; a margem bruta da aba `BDI` ([x]%) é outra medida. O dashboard deve nomear as duas sem ambiguidade.

## 3. Bloco `linhas`: indicadores unitários

| Campo | Significado deduzido | Origem | Trecho 1 da 2026-050 |
|---|---|---|---|
| `sup` | Supressão e limpeza de faixa, R$ por km | `S{n}` "LIMPIEZA DE FRANJA SERVIDUMBRE", coluna /kml | [valor omitido] |
| `civ` | Obra civil, R$ por torre | `S{n}` "OBRAS CIVILES", coluna /torres | [valor omitido] |
| `mon` | Montagem, R$ por tonelada | `S{n}` "MONTAJE TORRES" | [valor omitido] |
| `lan` | Lançamento, R$ por km | `S{n}` "LANZAMIENTO DE CABLES", coluna /kml | [valor omitido] |
| `nome`, `kv`, `km`, `tor`, `nat` | Identificação da linha | `Datos` | 500 kV; 101,44 km; 216 |

Todos em custo; a base não tem a visão de venda por linha.

## 4. Bloco `histogramas`

- `ini`: mês de início.
- `mo`: quantidade de pessoas por mês, em seis fases: `ind` (indiretos), `pre` (preliminares), `civ` (civil), `mon` (montagem), `lan` (lançamento), `com` (comissionamento).
- `eq`: quantidade por mês de cada tipo de equipamento (até 56 tipos por oferta).

Está em quantidade, como decidido para o dashboard.

## 5. Bloco `producao`: KPIs das atividades

Por linha: `km`, `torres`, `ton`, `escala` (mês), `diasUnid` (22 dias) e a lista de atividades. Cada atividade tem:

| Campo | Significado |
|---|---|
| `sec` | Seção: PRELIMINARES, OBRAS CIVILES, MONTAJE DE TORRES, TENDIDO DE CABLES, COMISIONAMIENTO |
| `grp`, `sub` | Grupo e subgrupo (por exemplo FUNDACIONES / Fundaciones tipo pila) |
| `nome` | Atividade |
| `ud`, `qtd` | Unidade e quantidade |
| `eq` | Número de equipes |
| `ini`, `fim` | Mês de início e de fim |

Unidades encontradas: km, torre, m, ensaio, mês, km fase+ccgg, torre amarre.

Com esses campos calcula-se a produção por equipe: quantidade ÷ (equipes × meses). Exemplo do trecho 1 da 2026-050: "Excavaciones tipo pila", 196 torres, 2 equipes, meses 4 a 8, ou seja, 19,6 torres por equipe por mês. A origem é a aba `CR{n}`.

Atividades que respondem aos KPIs pedidos:

| KPI | Atividades na base | Unidade |
|---|---|---|
| Fundações | Excavaciones e Preparación y concretado (pila, zapata), Clavación de estacas, Compactación | torre, m |
| Montagem | Premontaje, Izado, Montaje manual (estaiadas e autoportantes) | torre |
| Lançamento | Lanzamiento de conductores, de pararaios EHS e OPGW | km |
| Grampeação | Engrapado de conductores | torre |

O bloco traz ainda `fin`, com uma série mensal de valores por fase (`pre`, `civ`, `mon`, `lan`, `com`) e o mês inicial de cada uma. As somas não coincidem com o custo da fase na planilha (por exemplo, civil soma [valor omitido] contra R$ [valor omitido] em `R1`). Decidido: ignorar este bloco.

## 6. Bloco `solos`

Por linha: estados atravessados com a fração de cada um (`ufs`) e a lista de combinações de solo, tipo de fundação, estrutura e número de torres (`itens`). Origem provável: abas `Suelos` e `E{n}`.

## 7. Comparação com a leitura direta das planilhas-piloto

| Piloto | Base | Leitura direta | Situação |
|---|---|---|---|
| Engie 2026-050 | venda [valor omitido]; BDI [x]%; 720 torres | iguais | Confere |
| Celeo Lote 4 | venda [valor omitido]; BDI [x]%; `torres` vazio | venda igual; 1.725 torres em `Torres` | Confere, com torres ausentes na base |
| Axia Lote 02 | venda [valor omitido], do arquivo `…R2_COM REIDI BR-v01.xlsm` | venda [valor omitido], do arquivo `…R2_COM REIDI.xlsm` | **Arquivos diferentes.** O arquivo usado pela base não está mais na pasta com esse nome; o atual foi modificado depois |

Outras diferenças:

- **Peso das torres:** a base usa 12.269,9 t (aba `Resumen`); a aba `Torres` traz 12.208,8 t.
- **`mon` do trecho 2 da 2026-050** está vazio na base; a planilha traz R$ [valor omitido] por tonelada em `R2`.
- **Fundações por torre:** a base tem `civ`, que é a obra civil completa por torre. A decisão do dashboard é usar só fundações, que precisa ser calculado a partir dos grupos de fundações de `S{n}`.

## 8. Decisões (26/11/2026)

- **Uso da base:** serve para a carga inicial do novo sistema, uma única vez, e depois é descartada. Cada registro carregado fica marcado com a origem `base.json` e é substituído quando a planilha for extraída.
- **Bloco `fin`:** ignorar.
- **Margem do dashboard:** a margem bruta da aba `BDI` ([x]% na 2026-050), e não o campo `mg` da base.
- **Axia Lote 02:** o arquivo vigente é `Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm`. Os dados dessa oferta na base vêm de um arquivo anterior e serão substituídos pela extração.

- **Peso das torres:** a fonte oficial é a aba `Torres`. A base usa `Resumen`; o valor será substituído pela extração.
