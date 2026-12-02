# Cotações de fornecedores

Mudança `add-supplier-quote-ranking`. Desenho em `openspec/changes/add-supplier-quote-ranking/design.md`.

## Amostras

As pastas `3 - Cotações/3.2 - Recebido` das duas pilotos estão vazias. As cotações reais da `004-2026` estão em `8 - Cotações e Contratos`, que não fazia parte da cópia local; em 01/12/2026 a pasta foi copiada do G: (somente leitura lá) para `data/propostas/BRA-2026/004-2026/` (445 arquivos, 637 MB, mesma lista de arquivos) e inventariada (444 arquivos novos; nenhum dos 1.601 já inventariados mudou).

| Pasta | Conteúdo |
|---|---|
| `Proposta/Recebido/<categoria>/<fornecedor>` | Serviços: Sondagem, Engenharia, Topografia e Aerolevantamento, Estrutura, Fundações Especiais, Fundação Rio Paraná, Estudo de Navegação; propostas técnicas e comerciais, com revisões |
| `Fornecimentos/LOTE 4/<fornecedor>/<data R n>` | Materiais: cabos, cordoalhas, ferragens, isoladores, OPGW, estruturas, vergalhão |
| `Proposta/Equalização de propostas 004-2026.xlsx` | Equalização feita pela equipe, por categoria e fornecedor (total) |

No Lote 04 ficam 200 cotações (161 vigentes, de 40 fornecedores em 8 categorias); as demais são revisões superadas. Cópias idênticas (mesmo conteúdo) do mesmo lote contam uma vez; o mesmo nome de arquivo em `LOTE 4` e `LOTE 7` são cotações diferentes, cada uma com a sua revisão vigente. A cópia local não preservou a data de modificação dos arquivos; a vigente sai da revisão no nome.

## Funcionamento

1. Cotação recebida: arquivo PDF, DOC ou DOCX da seção de cotações, abaixo de `Recebido` ou `Fornecimentos` (nunca `Enviado` nem `Contratos`). Categoria e fornecedor saem das pastas; o lote, do "Lote N" nas pastas ou no nome. Na mesma família (nome sem a revisão), vale a maior revisão.
2. Extração (`extract_quote`), pedida na tela por categoria ou para todas: lê o texto já extraído pela análise de documentos, com a página; cada preço tem de aparecer no texto da página citada, senão o item é descartado. Proposta técnica, especificação ou desenho ficam como "Sem preços".
3. Normalização (`normalize_quote_items`), por categoria: agrupa os itens equivalentes de fornecedores diferentes em itens de comparação, com a unidade de comparação; a conversão de unidade é feita por tabela fixa. Associação incerta (descrição ambígua ou unidade sem conversão) vai para "Associações para confirmar" e só entra no ranking depois de confirmada.
4. Ranking por item e total por fornecedor, na base declarada na tela: preço unitário na unidade de comparação, mais impostos quando incluídos ou com alíquota informada; frete informado somado no total. Imposto ou frete não informado vira observação; nada é estimado. Avisos: não cotado, total parcial, validade vencida, soma dos itens diferente do total da cotação.

## Conferência com a equalização da equipe (01/12/2026)

Extração e normalização rodadas em Sondagem e Topografia e Aerolevantamento do Lote 04 (9 extrações, 72 mil tokens de entrada; 2 normalizações, 8 mil tokens de entrada).

| Categoria | Fornecedor | Total extraído da cotação | Equalização da equipe |
|---|---|---|---|
| Sondagem | Capital Geo | [valor omitido] | [valor omitido] |
| Sondagem | CSA Engenharia | [valor omitido] | [valor omitido] |
| Sondagem | D-GEO (Rev02) | [valor omitido] | [valor omitido] |
| Topografia e Aerolevantamento | Aerosat (Rev1) | [valor omitido] | [valor omitido] (aerolevantamento) |
| Topografia e Aerolevantamento | Altais (REV01) | [valor omitido] (soma dos itens) | [valor omitido] + [valor omitido] |
| Topografia e Aerolevantamento | INVAR | [valor omitido] | [valor omitido] + [valor omitido] |
| Topografia e Aerolevantamento | R-GEO | [valor omitido] | [valor omitido] + [valor omitido] |

Os totais conferem com a equalização, inclusive a escolha da revisão vigente (D-GEO Rev02, Capital Geo R01, Altais REV01, Aerosat Rev1). A equipe separa aerolevantamento (pré-leilão) e topografia (pós-leilão); o sistema mantém a categoria da pasta e mostra os itens de cada fase.

O ranking por item é mais detalhado que a equalização (22 itens em Sondagem, 34 em Topografia) e depende das associações confirmadas: em propostas de serviço, mobilização e itens "verba" ficam incertos até a confirmação (16 em Sondagem e 17 em Topografia nesta rodada). Por isso a tabela de totais mostra o total na base dos itens associados e o total da cotação. Todas as cotações estão com a validade vencida na data da consulta (emitidas entre setembro e outubro de 2026).

Nenhum arquivo original foi alterado e a planilha de custo não é lida nem escrita pelo módulo de cotações; o inventário seguinte à cópia não encontrou arquivo alterado.
