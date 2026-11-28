# Tasks

## 1. Importação

- [x] 1.1 Mapear as colunas da aba `PROGRAMACIÓN` (cabeçalho na linha 8)
- [x] 1.2 Implementar a importação idempotente, com chave por ano, código e data de entrega
- [x] 1.3 Tratar códigos compostos e células com quebras de linha

## 2. Regras

- [x] 2.1 Implementar a ligação com o inventário e a lista de registros sem pasta
- [x] 2.2 Definir com a equipe a correspondência dos estudos de leilão (`001-2026`, `004-2026`) com o controle (decidido em 28/11/2026: regra automática por leilão, lote e cliente; ver design.md)
- [x] 2.3 Implementar a classificação de resultado a partir das situações

## 3. Verificação

- [x] 3.1 Conferir a oportunidade 2026-050: seis revisões, última `PRESENTADA CONTRATADA`
- [x] 3.2 Conferir o total de registros importados com a planilha (2.330 em 26/11/2026; a contagem de 2.331 incluía o cabeçalho repetido da linha 13)
- [x] 3.3 Conferir que o arquivo do Controle de Ofertas não foi alterado
