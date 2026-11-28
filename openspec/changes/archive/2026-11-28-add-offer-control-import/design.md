# Design

## Context

O Controle de Ofertas (`FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - AAAA.MM.DD.xlsx`) tem, na aba `PROGRAMACIÓN`, uma linha por revisão entregue: 2.330 registros de 2017 a 2026 no arquivo de 26/11/2026. O cabeçalho está na linha 8 e se repete no meio da aba (linha 13). Há 121 códigos compostos ("70-2", "26A", "3-SE", "XXX"), 44 grupos de registros com o mesmo ano, código e data de entrega, e 122 oportunidades com mais de um registro marcado como vigente (`FILTRO` = 1). Datas de entrega são, em geral, números de série; 40 trazem texto ("SIN FECHA", "05/09/2023 - PT …"). Os estudos de leilão usam pastas `NNN-AAAA` com uma subpasta por lote, enquanto o controle dá um código próprio a cada lote e cliente.

## Goals / Non-Goals

**Goals:**
- Importar o controle sem alterá-lo, de forma repetível, a cada versão nova do arquivo.
- Ligar os registros às oportunidades (e aos lotes dos estudos de leilão) e listar os que não ligam.
- Dar a situação vigente, o resultado e o histórico de revisões de cada oportunidade.

**Non-Goals:**
- Importar as demais abas (contratações, apresentações mensais, gráficos).
- Editar o controle ou escrever nele.
- Tela própria: a situação é exposta pela API e usada pelas páginas das mudanças seguintes.

## Decisions

### Colunas pelo cabeçalho

As colunas são localizadas pelos rótulos do cabeçalho (ANO, CODIGO, AREA LIDER, CLIENTE, PROYECTO, FECHA DE ENTREGA, ANO DE APRESENTAÇÃO, VALOR ESTIMADO, OBSERVACIÓN, STATUS, FILTRO), e não por letra. Linhas que repetem o cabeçalho são ignoradas. Quebras de linha nas células são preservadas como `\n`; espaços nas pontas são removidos.

### Chave do registro

A chave é ano, código como escrito, data de entrega (ou o texto da data) e a ordem do registro entre os que têm esses três valores iguais, na ordem da planilha. Ano, código e data sozinhos fundiriam 44 grupos de revisões distintas. Reimportar o mesmo arquivo, ou um arquivo novo com linhas acrescentadas no fim, atualiza os registros sem duplicá-los. Registro que não aparece mais no arquivo novo é marcado como ausente, não apagado.

### Códigos compostos

O código é guardado como escrito e decomposto em número base e sufixo ("70-2" → 70 e "2"; "26A" → 26 e "A"). A ligação usa o número base (decisão de 28/11/2026). Código sem número ("XXX") não liga e o registro fica na lista dos sem oportunidade.

### Ligação

- Propostas: pasta `AAAA-NNN` ↔ registros com ano AAAA e número base NNN.
- Estudos de leilão (decisão de 28/11/2026): cada lote (subpasta da seção de estudo de custo) liga aos registros do ano do leilão cujo PROYECTO cita "Leilão NNN/AAAA" (também "Leillão") e o número do lote. Se a subpasta traz cliente entre parênteses ("Lote 02 (AXIA)"), o CLIENTE precisa conter esse nome. Um só código candidato liga; mais de um fica como ambíguo e nada é ligado.

A ligação é calculada na leitura, a partir do inventário atual: uma pasta nova passa a ligar sem reimportar o controle.

### Situação vigente e resultado

A revisão vigente é o registro com `FILTRO` = 1; com mais de um, vale o de data mais recente (e, na mesma data, o último da planilha), e o fato é informado. Sem nenhum, vale o mais recente, também informado. O resultado tem quatro classes (decisão de 28/11/2026):

| Resultado | Situações |
|---|---|
| ganha | PRESENTADA CONTRATADA |
| perdida | DENEGADA |
| encerrada | DESESTIMADA, DESCARTADA, ANULADA, PROYECTO PARALIZADO |
| em andamento | as demais (ELABORACIÓN, OPORTUNIDAD DE NEGOCIO, PRESENTADA …) |

### Origem

Cada registro guarda o arquivo, a aba e a linha de onde veio (`PROGRAMACIÓN!A2100`), e cada importação guarda nome, tamanho, data de modificação e hash do arquivo.

## Risks / Trade-offs

- Linhas inseridas no meio de um grupo com mesmo ano, código e data mudam a ordem e trocam a chave de dois registros → o efeito é atualizar os campos de um com os do outro; o total não muda.
- A regra de leilão depende do texto do PROYECTO; grafias novas podem não ligar → os lotes sem ligação e os ambíguos aparecem na resposta da API.
