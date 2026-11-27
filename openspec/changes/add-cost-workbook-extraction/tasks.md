# Tasks

## 1. Mapa de extração

- [ ] 1.1 Definir o formato do mapa declarativo (aba, apelidos, rótulo, coluna, endereço esperado)
- [ ] 1.2 Escrever o mapa das abas de resumo: `RT`, `R{n}`, `BDI`, `K`, `Info&Cond`, `Datos`
- [ ] 1.3 Escrever o mapa de `S{n}`, incluindo o bloco normalizado de custo e venda
- [ ] 1.4 Escrever o mapa de `HT`, `H{n}`, `DT`, `D{n}` e `CR{n}`
- [ ] 1.5 Escrever o mapa de `DesEquipos` (blocos por equipe: mão de obra, equipamentos e custos fixos)
- [ ] 1.6 Escrever o mapa das abas de engenharia (`Conductores`, `CG`, `Torres`, `Cadenas`, `Suelos`, `Fundaciones`, `Accesos`, `Limpieza`, `Travesias`, `Canteiros`, `Precip`)
- [ ] 1.7 Revisar o mapa com o orçamentista, incluindo as perguntas em aberto de `docs/mapeamento-base-json.md`

## 2. Leitor

- [ ] 2.1 Adaptar o leitor `xlsxlite` do painel atual para rodar no backend e manter os testes existentes passando
- [ ] 2.2 Implementar a leitura por fluxo da aba `DesEquipos`
- [ ] 2.3 Implementar a busca por rótulo com verificação do endereço esperado
- [ ] 2.4 Implementar o tratamento de erros de fórmula e de abas ausentes

## 3. Carga inicial

- [ ] 3.1 Implementar a carga única de `BASE/base.json`, com a origem marcada em cada registro e sem o bloco `fin`
- [ ] 3.2 Conferir a carga: 78 ofertas, 133 linhas, 124 registros de produção, 95 de solos
- [ ] 3.3 Documentar o descarte do `base.json` depois da carga

## 4. Persistência

- [ ] 4.1 Criar tabelas de linha, grupo de custo, atividade, histograma, desembolso, financeiros e dados técnicos
- [ ] 4.2 Gravar aba e célula de origem de cada valor
- [ ] 4.3 Versionar a extração por arquivo e data de modificação

## 5. Interface

- [ ] 5.1 Implementar na tela Planilha vigente o resumo de conferência da extração (linhas, abas lidas, erros de fórmula, identificação divergente, extensão, recálculo), conforme o protótipo complementar

## 6. Verificação

- [ ] 6.1 Criar testes com os valores de controle das três planilhas-piloto
- [ ] 6.2 Comparar o resultado da extração com os dados da carga inicial nas ofertas comuns e listar as diferenças
- [ ] 6.3 Conferir que os arquivos originais não foram alterados após a extração
- [ ] 6.4 Medir tempo e memória da extração de uma planilha de 46 MB, incluindo a aba `DesEquipos` (até 321 MB de XML)
