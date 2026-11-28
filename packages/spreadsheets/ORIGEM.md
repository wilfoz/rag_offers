# Origem do código

Os arquivos abaixo foram copiados, sem alteração, do painel atual `lt-ofertas-dashboard`
(`C:\Users\wilerson.rufino\Desktop\DEV\lt-ofertas-dashboard`), que não foi modificado.

- **Commit de origem:** `8216ad94b129960d516d3f341fc2ccd1763cb385` (10/11/2026), sem alterações locais nos arquivos copiados.
- **Data da cópia:** 27/11/2026, mudança OpenSpec `add-foundation-and-inventory`, tarefa 1.4.

| Arquivo aqui | Arquivo na origem | SHA-256 |
|---|---|---|
| `src/lib/xlsxlite.ts` | `src/lib/xlsxlite.ts` | `4918e93f3bd176bcba35a9143618aba602776839874907b71161aed3cfdd787f` |
| `src/lib/extract.ts` | `src/lib/extract.ts` | `203021b00539cbadca81820f9d312a3a524235e56a4c49acc38a5b895d4400df` |
| `src/lib/model.ts` | `src/lib/model.ts` | `aa02191dd3f103233821108054012e1079e4105eebe23f0a6f8cef6f56da0dc2` |
| `src/lib/scan.ts` | `src/lib/scan.ts` | `75e03c714d60bd2e304ec648c32b9baf88aff447970262e7700cd370eda2f867` |
| `src/lib/xlsxwrite.ts` | `src/lib/xlsxwrite.ts` | `1720bc96d380286f3fdef3cd16cb4748810286e6404bebd5b05c8b3ab5ded65d` |
| `src/types.ts` | `src/types.ts` | `74fde0a3ecf28d410b4ce05f03ab51d6e3eef55590ca4e0fb8e12c0462bc8caf` |
| `tests/xlsx.test.ts` | `tests/xlsx.test.ts` | `ecf9c78f5d1e6f1e071ac2bc6d80cde82cf88ba5cedcfc184afd9b023c92a100` |
| `tests/scan.test.ts` | `tests/scan.test.ts` | `468380b340d3dffbe129587069fc8e99888ecd63eb3b0e789510937e06ced496` |
| `tests/model.test.ts` | `tests/model.test.ts` | `9e48b5b52df2326cc43705293b68724c8b1190179338236cddd4cd660a66ae16` |
| `tests/execucao-extract.test.ts` | `tests/execucao-extract.test.ts` | `bc0ebd09ac81c05bb948adae443ae7fad78fda342aaa96d8b7bd4db6a39e9383` |
| `tests/histograma-extract.test.ts` | `tests/histograma-extract.test.ts` | `1b1d5902cf621f0c8e5160ca36259a1c122e3441b2580b5d94226ce245cb8713` |
| `tests/fixture.ts` | `tests/fixture.ts` | `f3c7fc7371b5b267490ccb4725c3bd6ef076e81e04453768001a10ed333e125a` |

`xlsxwrite.ts` não estava na lista da tarefa; foi copiado porque os testes de extração o usam
para montar planilhas de teste.

## O que não veio

- As regras de KPI (`producao.ts`, `solos.ts`, `histograma.ts`, `recursos.ts`, `stats.ts`) ficam para
  `add-cost-workbook-extraction`, que define os indicadores do novo sistema (diferentes do painel atual
  em margem, fundações por torre e peso das torres).
- Os componentes React.

## Base de referência

`tests/fixtures/base-referencia.json` (44 ofertas, 77 LTs, 43 histogramas) tem preços e margens.
É uma cópia local, fora do git; sem ela, os testes de paridade são pulados, como na origem.
Os testes copiados com planilhas reais procuram os arquivos em `G:` ou na pasta da variável `LT_AMOSTRAS` (nome da origem, mantido).

## Regra

Não editar os arquivos copiados. Correções ou extensões vão em módulos novos deste pacote,
para que a comparação com a origem continue possível pelo SHA-256.

## Versão do TypeScript

O pacote compila com o TypeScript 5.6, a versão da origem. O TypeScript 6 incorporou ao `lib.dom` tipos
que o código copiado marca com `@ts-expect-error` (`scan.ts`, `values()` do diretório), e a diretiva passa a
dar erro; trocar de versão exigiria editar o arquivo copiado. Os testes rodam com os mesmos 43 casos da origem.

## Código novo deste projeto

`src/extraction/` (`reader.ts`: leitor com tipo de célula e leitura por fluxo; `extraction-map.ts`: mapa declarativo;
`model.ts`: resultado; `engine.ts`: motor; `extractors.ts`: extratores; `extract-cost-workbook.ts`: orquestração) e
`maps/calculo-lt.json` foram escritos para a mudança `add-cost-workbook-extraction` e não vêm da origem; a mudança
`refactor-english-clean-architecture` os renomeou para o inglês (antes `src/extracao/` e `mapas/`; mapa na versão 2.0.0).
Eles não alteram os arquivos copiados acima. Testes: `tests/extraction.test.ts` (planilhas sintéticas montadas por
`tests/synthetic-workbook.ts`) e `tests/extraction-pilots.test.ts` (valores de controle das planilhas-piloto, lidas de
`data/propostas/BRA-2026` ou da pasta da variável `PILOT_PROPOSALS_DIR`; pulados sem a cópia local).
