# Extração da planilha de custo

**Data:** 28/11/2026 · **Mudança:** `add-cost-workbook-extraction` · **Mapa:** `packages/spreadsheets/maps/calculo-lt.json`, versão 2.0.0 (chaves em inglês desde 28/11/2026; a 1.1.0 trouxe a revisão com o orçamentista).

Este documento descreve como a planilha "Calculo LT" vigente é lida e gravada, registra as medições e a comparação com a carga inicial e lista o que falta o orçamentista confirmar.

## 1. Como funciona

1. O orçamentista indica a planilha vigente na tela Planilha vigente e confirma ("Confirmar e extrair"). A extração entra na fila de tarefas.
2. O trabalhador abre o arquivo só para leitura, lê os valores gravados (o último cálculo salvo pelo Excel), sem executar macros nem recalcular, e confere no fim que o tamanho e a data de modificação do arquivo não mudaram.
3. As linhas (LT ou trecho) vêm da aba `Datos`. As séries `CR{n}`, `S{n}`, `H{n}`, `Risk{n}`, `R{n}` e `D{n}` só são lidas para as linhas que existem em `Datos`. A extensão oficial de cada linha é a de `R{n}` ("Longitud de la Línea"); a de `Datos` fica para conferência e vale só quando `R{n}` não traz a extensão.
4. Cada valor é procurado pelo rótulo, na coluna indicada no mapa. O endereço do mapa é só verificação: se o rótulo estiver em outra linha, o valor é lido pela posição do rótulo e a diferença fica registrada (caso da aba `K` da Axia).
5. Erro de fórmula (`#REF!`, `#N/A`…) é gravado como valor indisponível, com o tipo do erro; nunca como zero. Aba ausente é registrada e as demais são extraídas.
6. O resultado vai para as tabelas `extraction_*` (migrações `0004_cost_extraction.sql` e `0005_extraction_risks_length.sql`). Todo valor leva a origem no formato do Excel (`RT!S42`); séries mensais levam o intervalo (`HT!D7:BK7`).
7. A extração é versionada por arquivo, data de modificação, tamanho e versão do mapa. Extrair de novo a mesma versão não duplica (a tarefa devolve a extração existente); "Extrair novamente" na tela força uma nova leitura e a anterior fica como substituída. Uma versão nova do arquivo gera outra extração e as anteriores ficam no histórico.
8. A extração da planilha vigente substitui a carga inicial (`base.json`) da mesma oportunidade e escopo.

### O mapa

O mapa é um arquivo de configuração, revisável sem mexer no código. Para cada aba ele traz o nome da lista oficial, os apelidos (`Conductores` para `Condutores`, `Travesias` para `Travessias`), os limites de leitura e o que extrair:

| Primitiva | Para quê | Abas |
|---|---|---|
| `campos` | Um valor ao lado de um rótulo | `Info&Cond`, `RT`, `R{n}`, `BDI`, `CR{n}` (escala, extensão, torres), `Travessias` (custo por travessia) |
| `tabelas` | Linhas entre dois rótulos, com seções, grupos, subtotais e total | `RT` e `R{n}` (grupos de custo), `S{n}` (atividades), `DT` e `D{n}` (itens e totais do desembolso), `Risk{n}` (riscos por categoria) |
| `tabelasPorLinha` | Uma linha por LT, numerada a partir de 1, com colunas fixas ou nomeadas pelo cabeçalho | `Datos`, `Condutores`, `CG`, `Torres`, `Fundaciones`, `Accesos`, `Limpieza` |
| `matrizes` | Colunas por LT (ou por item) e linhas por rótulo ou em lista | `K`, `Travessias`, `Canteiros`, `Precip` |
| `seriesMensais` | Blocos mensais sob títulos, com o mês pela data da planilha, e o total de mão de obra por mês (soma do bloco de mão de obra por atividade) | `HT`, `H{n}` |
| extratores | Estruturas próprias, com as colunas nos parâmetros do mapa | `CR{n}` (cronograma), `DesEquipos` (equipes, lida por fluxo), `Suelos` (solos), `Cadenas` (cadeias) |

A validação do mapa (`validarMapa`) roda ao carregá-lo: colunas, endereços, campos repetidos e séries sem aba.

### Conferência

A tela Planilha vigente mostra, depois da extração: linhas encontradas (com a origem na aba `Datos`), abas lidas sobre as previstas, erros de fórmula por aba, identificação (cliente de `Info&Cond` contra o da pasta; nos estudos de leilão, também o número e o ano do leilão), extensão de `R{n}` contra `Datos`, riscos lidos, avisos (bloco do histograma vazio, pessoal indireto zerado em `HT` com cargos na aba `Indirectos`, `R{n}` sem extensão), rótulos fora do endereço esperado e o aviso de recálculo. Não é possível confirmar se a planilha foi recalculada antes de salva; quando o arquivo está em cálculo manual, o aviso diz que os valores podem estar defasados.

## 2. Medições (tarefa 6.4)

Leitura completa de cada planilha-piloto, no computador de desenvolvimento (Node 24), com `process.resourceUsage().maxRSS`:

| Planilha | Tamanho | Tempo | Pico de memória | Registros gravados |
|---|---|---|---|---|
| Axia Lote 02 (`R2_COM REIDI`) | 46,2 MB | 1,8 s | 564 MB | 3.069 + 150 equipes |
| Celeo Lote 4 (`V08d CIERRE`) | 42,7 MB | 1,3 s | 524 MB | 4.434 + 150 equipes |
| Engie Asa Branca (`R2.v04`) | 39,4 MB | 1,2 s | 521 MB | 3.999 + 150 equipes |

A aba `DesEquipos` da Axia tem 321 MB de XML (cerca de 7.700 linhas). Ela é lida por fluxo: o XML passa em pedaços de até 1 MB e nunca é montado inteiro. A leitura dessa aba, isolada, leva de 1,1 s a 1,8 s, com pico de 176 a 260 MB. A extração completa também roda com o heap limitado a 512 MB (`--max-old-space-size=512`). No contêiner, a extração da Engie levou 2,4 s.

## 3. Comparação com a carga inicial (tarefa 6.2)

Ofertas comuns entre `base.json` (10/11/2026) e as planilhas-piloto. "=" quando a diferença é menor que 0,05%.

| Campo da base | Origem na extração | Engie 2026-050 | Celeo Lote 04 | Axia Lote 02 |
|---|---|---|---|---|
| `v` venda do contrato | `BDI!F2` | = | = | ≠ [valor omitido] × [valor omitido] |
| `c` custo total | `BDI!F37` | = | = | ≠ [valor omitido] × [valor omitido] |
| `epc` custo EPC com impostos | `RT!L42` | = | = | ≠ [valor omitido] × [valor omitido] |
| `sup` suprimentos | `RT!L27` | = | = | = |
| `serv` serviços | `RT!L36` | = | = | ≠ [valor omitido] × [valor omitido] |
| `bdi` BDI final | `BDI!E40` | = | = | ≠ [x]% × [x]% |
| `k` coeficiente de venda | `K` resumo | = | arredondado na base (1,317 × 1,3173) | ≠ 1,490 × 1,4847 |
| `cont` contingência | `K` resumo | arredondado na base | arredondado na base | = |
| `alvo` margem-alvo | `K` resumo | = | = | = |
| `km` extensão | `Datos` | = | = | = |
| `torres` | `Torres` | = | vazio na base; 1.725 na extração | = |
| `ton` peso das torres | `Torres` | 12.270 × 12.209 t | 31.692 × 31.534 t | 1.003 × 998 t |

Por linha (bloco `linhas`), na Engie e na Celeo, `sup`, `civ` e `lan` conferem com `S{n}` ("LIMPIEZA DE FRANJA SERVIDUMBRE" por km, "OBRAS CIVILES" por torre e "LANZAMIENTO DE CABLES" por km). O `mon` da base difere do "Montaje/ton" de `R{n}` em 0,5% ([valor omitido] × [valor omitido] na linha 1 da Engie): a base usa o R$/t do grupo "MONTAJE TORRES" de `S{n}`. O trecho 2 da Engie não tem `mon` na base; a extração traz R$ [valor omitido]/t. O cronograma (`producao`) e os solos conferem atividade por atividade e item por item na Engie e na Celeo.

Explicação das diferenças:

- **Axia Lote 02:** a base foi gerada de outro arquivo (`…R2_COM REIDI BR-v01.xlsm`, pasta "Escala 5 x 2"); a vigente é `…R2_COM REIDI.xlsm` (decisão de 26/11/2026). As diferenças, inclusive as do cronograma (39 de 44 atividades), vêm do arquivo, não da leitura.
- **Peso das torres:** a base usa a aba `Resumen`; a fonte oficial é `Torres` (decisão de 26/11/2026).
- **Arredondamento:** a base grava `k` com três casas e `cont` com quatro.

## 4. Descarte do base.json (tarefa 3.3)

A carga inicial roda uma única vez, fora do contêiner (a pasta `BASE` não entra na imagem):

```
npm run build -w @rag-ofertas/spreadsheets && npm run build -w backend
DATABASE_URL=postgres://<usuário>:<senha>@localhost:5433/rag_ofertas npm run load-initial-base -w backend -- ../BASE/base.json
```

O comando aplica as migrações, grava as 78 ofertas como extrações de origem `base_json`, com os registros dos cinco blocos em `initial_load_record` (o `fin` de `producao` é descartado), e mostra as contagens. Uma segunda execução é recusada. A contagem com o `base.json` de 10/11/2026 foi conferida num banco de teste: 78 ofertas, 133 linhas, 78 histogramas, 124 registros de produção, 95 de solos e 10 ofertas marcadas com erro de cálculo (teste `backend/test/modules/cost-extraction/initial-load-real.test.ts`).

Depois da carga e da conferência das contagens:

1. O sistema não lê mais o `base.json`: a carga é recusada se repetida, e nenhum outro módulo abre o arquivo.
2. A pasta `BASE/` pode ser arquivada fora do projeto pelo responsável. Não é apagada pelo sistema (a regra do projeto é não alterá-la). O teste de conferência da carga é pulado quando o arquivo não existe.
3. Cada registro carregado continua marcado com a origem `base.json` e o arquivo de planilha informado pela base. Quando a planilha vigente da oferta é extraída, a extração da carga inicial fica como `superseded` e passa a apontar a extração que a substituiu.

## 5. Revisão com o orçamentista (tarefa 1.7, 28/11/2026)

| # | Pergunta | Resposta | O que mudou |
|---|---|---|---|
| 1 | Montagem por tonelada: `S{n}` ([valor omitido]) ou `R{n}` ([valor omitido])? | `R{n}` | Os dois continuam extraídos; o dashboard usa "Montaje/ton" de `R{n}` |
| 2 | Desembolso: valor do mês = fração × total? | Confirmado | — |
| 3 | Pessoas da equipe = soma da mão de obra? | Confirmado; o total de pessoas por linha vem da soma de `H{n}` | Série `total_mao_de_obra` por mês em `HT` e em cada `H{n}` (soma do bloco de mão de obra por atividade; sem ele, pessoal direto mais indireto) |
| 4 | Cadeias = torres × cadeias por torre? | Confirmado | — |
| 5 | Sem pessoal indireto em `HT` na Axia é esperado? | Não: provável erro da planilha; a aba `Indirectos` tem os cargos | Aviso quando um bloco do histograma vem vazio e quando o pessoal indireto de `HT` está zerado com cargos em `Indirectos`; os valores não são corrigidos |
| 6 | Extensão: `R1` (61,6 km) ou `Datos` (57,6 km) na Axia? | `R{n}`, em todas as planilhas | `R{n}` passa a ser a fonte oficial; `Datos` fica como conferência e alternativa. Na Axia, a extensão total passa de 62,5 para 66,5 km |
| 7 | "LEILÃO 002-2026" na Axia é herança? | Herança de outro estudo, erro de lançamento | Nada: a conferência continua mostrando a divergência e vale a identidade da pasta |
| 8 | Qual cópia do Lote 4 CIERRE é a vigente? | A da pasta `cierre enviado a celeo 29.10.2026 FINAL` | Indicada no ambiente de desenvolvimento; o teste de controle usa essa cópia |
| 9 | Margem-alvo: "MARGEN ESPAÑA" do resumo de `K`, 16% sem ela? | Confirmado: 16% quando a planilha não indica | — |
| 10 | `Risk{n}` entra? | Entra | Riscos por categoria com situação, riscos perceptíveis, consideração, impacto, classe, ponderação, impacto ponderado e extra custo (tabela `extraction_risk`) |
| 11 | Valor contratado da 2026-050: R$ [valor omitido] × R$ [valor omitido] | O Controle de Ofertas provavelmente considera outra revisão do estudo; a vigente tem três trechos que somam R$ [valor omitido] | Fica para a importação do Controle de Ofertas (`add-offer-control-import`) |

O mapa passou à versão 1.1.0. Como a versão do mapa faz parte da versão da extração, a próxima extração de cada planilha gera um registro novo e a anterior fica no histórico.
