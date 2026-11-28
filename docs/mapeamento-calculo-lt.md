# Mapeamento das planilhas "Calculo LT"

**Data:** 26/11/2026 · **Base:** leitura dos valores gravados (sem recalcular) das três planilhas-piloto.

| Piloto | Arquivo | Abas (visíveis) |
|---|---|---|
| Engie — Asa Branca (2026-050) | `Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm` | 153 (95) |
| Celeo — Lote 4 (004-2026) | `Lote 4   (V08d 29.10.2026) - 5+2 (opción final) - CIERRE.xlsm` | 122 (63) |
| Axia — Lote 02 (004-2026) | `Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm` | 146 (64) |

O que não foi lido: a aba `DesEquipos` além das primeiras 140 linhas (ela tem cerca de 7.700 linhas e de 165 a 321 MB de XML por planilha) e, nas demais abas, linhas além da 700 e colunas além da 80. A aba `Fundaciones` (até 4.728 linhas) foi lida só até a linha 700.

## 1. Conclusões principais

1. **As três planilhas são o mesmo modelo.** 104 abas existem nas três com o mesmo nome, e os rótulos das abas de resumo estão nas mesmas células (conferido em RT, R1, BDI, S1, Info&Cond, Datos, Torres).
2. **A planilha é organizada por linha (LT ou trecho).** Cada planilha comporta até 10 linhas. As séries numeradas são uma aba por linha: `CR1` é o cronograma da linha 1, `CR2` o da linha 2, e assim por diante. As abas `RT`, `HT` e `DT` são os totais.
3. **Os indicadores do dashboard já estão calculados** nas abas `RT`, `R{n}`, `S{n}`, `BDI` e `HT`. O trabalho é de leitura e normalização, não de cálculo novo.
4. **A leitura deve ser por rótulo, não por endereço fixo.** A aba `K` da planilha Axia tem as linhas deslocadas em relação às outras duas; o mesmo pode ocorrer em outras abas de outras versões.
5. **Os campos de identificação da planilha não são confiáveis.** A planilha Engie Asa Branca traz em `Info&Cond` "LEILAO-004-2025 / LOTE 02", herdado de outro estudo. A identidade da oportunidade deve vir da pasta e do Controle de Ofertas.

## 2. Nomes de abas: lista oficial × planilhas

Três nomes da lista oficial estão escritos de outra forma nas planilhas:

| Lista oficial | Nome real na planilha |
|---|---|
| Condutores | `Conductores` |
| Sinalizacion | `Señalizacion` |
| Travessias | `Travesias` |

Todas as outras abas da lista existem nas três planilhas. As planilhas Engie e Axia têm também as séries de 6 a 10 (`CR6`…`CR10` etc.), ocultas; a do Lote 4 só vai até 5.

Abas fora da lista oficial que são necessárias para o dashboard: `RT`, `HT`, `DT`, `BDI`, `K`. Úteis como apoio: `Resumen`, `Ratios coste`, `E{n}`, `M{n}`, `PU{n}`, `Checks`, `CASHFLOW ELECNOR`.

## 3. O que cada aba contém

| Aba | Título na planilha | Conteúdo |
|---|---|---|
| `Info&Cond` | Información y condiciones de la oferta | Leilão, projeto, cliente, datas, CAPEX e RAP ANEEL; matriz de responsabilidades (cliente × Elecnor) para engenharia, suprimentos, construção, meio ambiente, fundiário; REIDI |
| `Datos` | Datos generales del proyecto | Uma linha por LT: tensão, nome, extensão, estados de destino |
| `Equipos` | — | Equipes: produção de referência, custo diário de mão de obra e de equipamento, H.H. e H.M. por equipe, mobilização |
| `DesEquipos` | — | Composição de cada equipe, em blocos: mão de obra por cargo (quantidade, salário, alimentação, alojamento, saúde e folgas por dia), equipamentos e ferramentas (quantidade, aluguel, combustível e manutenção por dia) e custos fixos. Conferidas só as primeiras 140 linhas da planilha Engie |
| `DB_CAL`, `DB_CGA`, `DB_OPGW`, `DB_CTI`, `DB_AIS` | Bases de datos | Catálogos de cabos de alumínio, cabos para-raios, OPGW, cabos de aço para estais, isoladores |
| `DB_TOR`, `DB_FUN` | Bases de datos | Séries de estruturas; solos e fundações |
| `DB_MO`, `DB_EQ`, `DB_FI` | Costes mensuales / fijos | Custos mensais de mão de obra, de equipamentos e custos fixos |
| `Conductores`, `CG`, `Torres`, `Tirantes`, `Cadenas`, `Amortiguacion`, `Señalizacion`, `Tierras` | — | Engenharia por linha: cabos, para-raios, torres (quantidade, peso, vão médio), cadeias, amortecimento, sinalização, aterramento |
| `Cantidades`, `Precios`, `Materiales`, `Impuestos` | Cantidades / Precios unitarios / Resumen de materiales / Impuestos | Quantidades por linha, preços por fabricante, resumo de materiais e impostos por estado de destino |
| `Suelos`, `Fundaciones` | Suelos y tipos de fundaciones | Distribuição de solos e volumes de fundação por linha |
| `Travesias`, `Limpieza`, `Accesos` | — | Travessias, limpeza de faixa (ha e km) e acessos por dificuldade, por linha |
| `Canteiros` | Implantação, manutenção e desmobilização de canteiros | Canteiro principal e avançados: quantidade, mobilização, custo mensal, desmobilização |
| `Indirectos` | Indirectos generales de proyecto | Indiretos e rateio por linha |
| `Precip` | Precipitaciones | Classe de chuva por mês e por linha |
| `Insumos` | Insumos | Insumos por linha |
| `CR{n}` | Cronograma de servicios | Atividades da linha n: quantidades, duração, custo e distribuição mensal |
| `S{n}` | Total servicios | Serviços da linha n por atividade: quantidade, custo próprio, subcontratado, resultado final, índices por km e por torre, e bloco normalizado com custo e venda |
| `H{n}` / `HT` | Histograma de personal | Histograma mensal da linha n / total |
| `Risk{n}` | Análisis de riesgos | Riscos da linha n: situação, impacto, ponderação |
| `R{n}` / `RT` | Resumen costos y ventas | Custo e venda por grupo, da linha n / total; dados básicos e índices |
| `D{n}` / `DT` | Cronograma de desembolsos | Desembolso mensal, custo e venda, da linha n / total |
| `K` | Coeficientes de venta | Garantias, seguros, financeiros, contingências, estrutura, margem e coeficientes de venda por linha |
| `BDI` | — | Venda, custos sobre venda, margem bruta, BAI e BDI (Brasil, Espanha, consolidado) |

## 4. Origem dos indicadores do dashboard

Endereços conferidos nas três planilhas, salvo indicação. `{n}` é o número da linha. Na extração, localizar pelo rótulo e usar o endereço apenas como verificação.

| Indicador | Custo | Venda | Observação |
|---|---|---|---|
| Total do projeto | `RT` linha "TOTAL EPC", coluna D (custo neto) | `RT` "TOTAL EPC", coluna S | Coluna L traz o custo com todos os impostos |
| Preço do projeto por km | `RT` "TOTAL (incl. IMPUESTOS)", coluna G | mesma linha, coluna H | Extensão em `RT` "Longitud de la Líneas" |
| Serviços preliminares por km | `RT` "PRELIMINARES", coluna D ÷ km | coluna S ÷ km | Por linha: `R{n}` |
| Fundações por torre | `S{n}`, grupos "FUNDACIONES TIPO …", coluna T (/torres) | bloco normalizado de `S{n}` ÷ torres | Decidido: só fundações. Não usar "Obra Civil/torre" de `R{n}`, que inclui acessos e limpeza |
| Montagem por tonelada | `R{n}` "Montaje/ton" | `RT` "MONTAJE TORRES", coluna S ÷ peso das torres | Peso em `Torres` |
| Lançamento por km | `R{n}` "Tendido/km" | `RT` "TENDIDO", coluna S ÷ km | — |
| Canteiros | `RT` "PATIOS Y ALMACENES", coluna D | coluna S | Detalhe em `Canteiros` |
| Financeiros | `BDI`: margem bruta (a que o dashboard mostra), impostos, BAI, BDI Brasil, BDI final | `BDI` "Venta contrato" | Coeficientes em `K` |
| KPIs de atividade | `S{n}`: fundações, "MONTAJE TORRES", "LANZAMIENTO DE CABLES", "ENGRAPADO SUSPENSIONES" (quantidade, unitário, total) | bloco normalizado de `S{n}` | Produções de referência em `Equipos` |
| Histograma mensal | `HT` | — | Ver nota abaixo |
| Desembolso mensal | `DT`, coluna D | `DT`, coluna G | Meses a partir da coluna M |

**Histograma.** `HT` tem quatro blocos, nas mesmas linhas nas três planilhas: pessoal direto por função (linha 6), equipamentos por tipo (230), pessoal indireto por função (433) e mão de obra por atividade (636). Os meses começam na coluna D. Os valores são quantidades de pessoas e de equipamentos por mês, não horas. Para homem-hora e máquina-hora é preciso um fator de horas; a aba `Equipos` tem as colunas "H.H." e "H.M." por equipe. Decidido: o dashboard mostra quantidades, sem conversão para horas.

**Venda por atividade.** Em `S{n}`, o bloco à direita (a partir da coluna Z) repete cada atividade com unidade, quantidade, custo e venda. O total de venda desse bloco coincide com o subtotal de serviços de `R{n}` (conferido na linha 1 da planilha Engie).

## 5. Valores de controle lidos

Servem como caso de teste da extração. Valores arredondados.

| | Engie Asa Branca | Celeo Lote 4 | Axia Lote 02 |
|---|---|---|---|
| Linhas | 3 (500 kV) | 3 (525 kV) | 2 (230 e 138 kV) |
| Extensão total | 349,6 km | 863,1 km | 62,5 km |
| Torres | 720 | 1.725 | 145 |
| Peso das torres (aba `Torres`) | 12.209 t | 31.534 t | 998 t |
| Custo neto (RT) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Venda (RT) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Custo por km | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Venda por km | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Margem bruta (BDI) | [x]% | [x]% | [x]% |
| BDI final | [x]% | [x]% | [x]% |
| Montagem por t, linha 1 (custo) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |
| Lançamento por km, linha 1 (custo) | R$ [valor omitido] | R$ [valor omitido] | R$ [valor omitido] |

Na planilha Engie os suprimentos principais são do cliente; por isso o total é quase só serviços.

## 6. Problemas de qualidade encontrados

- **Erros de fórmula gravados:** `#REF!` em `Resumen` (volumes civis), `Ratios coste`, `R{n}` e `Checks`; `#N/A` em `Materiales`, `Insumos` e `Travesias`. A extração deve registrar o erro e não convertê-lo em zero.
- **Aba `Resumen` desatualizada na planilha Engie:** serviços zerados, enquanto `RT` traz os valores. Usar `RT` e `R{n}` como fonte.
- **Extensões diferentes entre abas:** no Lote 4, `Datos` traz 307 e 330 km para as linhas 1 e 2, e `R1` e `R2` trazem 307,5 e 336,6 km. Decidido em 26/11/2026: a fonte oficial é `Datos`; revisto em 28/11/2026: a fonte oficial é `R{n}` (seção 8).
- **Identificação herdada** de outro estudo em `Info&Cond` (item 1.5).
- **Valores gravados:** a leitura usa o último cálculo salvo pelo Excel. Se a planilha foi salva sem recalcular, os valores podem estar defasados.
- **Valor contratado:** o Controle de Ofertas registra para a 2026-050 o valor de R$ [valor omitido] para o trecho MNII–JN2, e a planilha `R2.v04` traz R$ [valor omitido] para os três trechos. A relação entre a planilha vigente e a revisão contratada precisa ser confirmada.

## 7. Decisões do orçamentista (26/11/2026)

- Fundações por torre considera só fundações.
- O histograma permanece em quantidade.
- A fonte oficial da extensão é `Datos`.
- A fonte oficial do peso das torres é `Torres`.
- As abas `RT`, `HT`, `DT`, `BDI` e `K` entram na lista oficial.
- A aba `DesEquipos` deve ser lida.

## 8. Revisão do mapa de extração (28/11/2026)

- A fonte oficial da extensão passa a ser `R{n}`; `Datos` fica como conferência. Substitui a decisão de 26/11/2026.
- Montagem por tonelada no dashboard: "Montaje/ton" de `R{n}`.
- A aba `Risk{n}` é extraída.
- Pessoas: por equipe, a soma da mão de obra da `DesEquipos`; por linha e por mês, a soma da mão de obra de `H{n}`.
- Na Axia Lote 02, o pessoal indireto zerado em `HT` é provável erro da planilha (a aba `Indirectos` tem cargos).
- A identificação "LEILÃO 002-2026" da Axia é herança de outro estudo.
- Lote 04: a vigente é a cópia de `cierre enviado a celeo 29.10.2026 FINAL`.
- Valor contratado da 2026-050: o Controle de Ofertas provavelmente considera outra revisão do estudo; a planilha vigente tem três trechos que somam R$ [valor omitido].

Detalhes em `extracao-planilha-custo.md`.
