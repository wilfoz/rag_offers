# Design

## Context

As três planilhas-piloto compartilham 104 abas com os mesmos nomes e os mesmos rótulos nas abas de resumo. Diferenças encontradas: três nomes da lista oficial têm outra grafia (`Conductores`, `Señalizacion`, `Travesias`), a aba `K` da planilha Axia tem linhas deslocadas, e há `#REF!` e `#N/A` gravados. A aba `DesEquipos` tem de 165 a 321 MB de XML. O painel atual já extrai, em TypeScript, as abas `Info&Cond`, `RT`, `BDI`, `Resumen`, `Ratios coste`, `HT`, `Datos`, `Suelos` e `CR1` a `CR10`, com um leitor próprio que descompacta só os XML necessários.

## Goals / Non-Goals

**Goals:**
- Extrair os dados necessários ao dashboard e à proposta das três planilhas-piloto.
- Rastrear cada valor até aba e célula.
- Tolerar variações de posição entre versões do modelo.

**Non-Goals:**
- Recalcular a planilha ou executar macros.
- Alterar a planilha.

## Decisions

### Partir do extrator do painel atual

O leitor `xlsxlite` e a extração existentes são a base; a mudança acrescenta as abas que faltam (`R{n}`, `S{n}`, `H{n}`, `DT`, `D{n}`, `K`, `DesEquipos` e as de engenharia) e as novas definições de indicador. A base de referência de 44 ofertas continua valendo para as abas já lidas.

### Ler valores gravados, em modo somente leitura e por fluxo

Abrir a planilha inteira em memória é inviável pelo tamanho. Lê-se o último valor calculado pelo Excel. A aba `DesEquipos` exige leitura por fluxo, que o leitor atual pode não ter. Alternativa: recalcular com LibreOffice, descartada por causa das macros e do risco de divergência.

### Localizar por rótulo, com o endereço esperado como verificação

O endereço fixo falha quando linhas são inseridas (caso da aba `K`). O rótulo é buscado na coluna esperada; se estiver em outra linha, o valor é lido e a diferença é registrada.

### Mapa de extração declarativo e versionado

As abas, rótulos e colunas ficam num arquivo de configuração, e não no código, para que o orçamentista possa revisar e para acomodar novas versões do modelo.

### Apelidos para nomes de aba

A lista oficial e a planilha divergem em três nomes; o mapa aceita grafias alternativas.

### Valores de controle como teste

Os totais da seção 5 do mapeamento viram testes automatizados da extração.

## Risks / Trade-offs

- Planilha salva sem recalcular → valores defasados; registrar data de modificação e avisar na página.
- Definições novas de indicador (margem bruta da aba `BDI`, só fundações por torre, peso pela aba `Torres`, produção por equipe) fazem os números diferirem dos do painel atual → diferença confirmada pelo solicitante; documentar na tela de origem do indicador.
- Novas versões do modelo com abas renomeadas → a extração falha de forma explícita na aba ausente, sem interromper as demais.
- A carga inicial de `BASE/base.json` traz dados de arquivos que podem não ser mais os vigentes (caso da Axia Lote 02) e dez ofertas com erro de cálculo → marcar a origem de cada registro e substituí-lo quando a planilha for extraída.
