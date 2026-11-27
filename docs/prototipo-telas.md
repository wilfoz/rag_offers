# Protótipo das telas (`Prototipagem/`)

**Data:** 27/11/2026 · **Arquivo:** `Prototipagem/RAG Ofertas.dc.html`, com o sistema de design Broadsheet em `Prototipagem/_ds/`.

**Como foi lido:** pelo código-fonte do protótipo (estrutura das telas, textos, dados de exemplo e folha de estilos). Não foi possível abri-lo no navegador do ambiente de análise, porque ele carrega React e Babel de um endereço externo bloqueado; por isso não há conferência visual de espaçamento, cores aplicadas ou comportamento de clique.

Os dados do protótipo são fictícios ("Cliente Alfa", "LT 500 kV Serra Azul – Vale Novo", oportunidade 2026-031), e os endereços de célula mostrados (por exemplo `R1!F46`, `S1!J40:J52`) são ilustrativos. Os endereços reais estão em `mapeamento-calculo-lt.md`.

## 1. Estrutura geral

- **Cabeçalho:** nome do sistema, identificação da oportunidade (código, tipo, cliente, empreendimento) e navegação com quatro páginas: **Projeto**, **Dashboard**, **Cotações** e **Consulta**. A página aberta fica destacada e é lembrada entre visitas.
- **Painel de origem:** painel lateral que abre ao clicar em qualquer valor de qualquer página. É o elemento central do protótipo.
- **Largura máxima** de 1.320 px, conteúdo alinhado à esquerda.

## 2. Painel de origem

Mostra, conforme o tipo do valor:

| Tipo | Conteúdo |
|---|---|
| Planilha de custo | Arquivo, aba e célula, revisão (por exemplo "R1 · vigente, com REIDI") |
| Documento | Arquivo, seção ou cláusula, remessa ou revisão e o trecho citado |
| Indicador calculado | Fórmula e cada origem com valor e endereço |
| API externa | Fonte, ponto consultado e período (usado no clima) |

Rodapé fixo: "Arquivo original somente leitura · extraído em <data>" e o botão "Abrir arquivo". O valor que abriu o painel fica destacado na página.

## 3. Página do projeto

Cabeçalho da página: oportunidade, título da LT, cliente, data da análise, revisão da proposta e número de pendências. Botões: "Arquivos complementares" e "Abrir dashboard".

| Seção | Conteúdo no protótipo |
|---|---|
| Informações gerais (9 campos) | Cliente, empreendimento, tensão, extensão (total e por trecho), circuitos, municípios e estados, recebimento do RFP, entrega da proposta, data-base de preços |
| Engenharia (8 campos) | Estruturas, peso das torres, fundações, cabo condutor, para-raios e OPGW, isoladores, travessias, topografia |
| Escopo dos serviços | Três colunas: Contratada, Fornecimento do cliente, Excluído |
| Condições comerciais e contratuais (8 campos) | Prazo de execução, marcos, medição, pagamento, garantia, multas, adiantamento, riscos |
| Histórico climático | Dois gráficos de barras por mês: chuva média mensal (mm) e rajada máxima média (m/s), com os meses críticos destacados, a distância do ponto consultado ao eixo da linha e um parágrafo que relaciona os meses críticos com o cronograma |
| Situação da proposta | Situação no Controle de Ofertas, revisão atual, campos do template preenchidos ("48 de 61"), tabela de pendências (campo, documento e seção, motivo), histórico de revisões, botões "Abrir minuta PT", "Abrir minuta PC" e "Aprovar revisão" |
| Documentos-fonte | Contagem de remessas e de arquivos; tabela com arquivo, seção, remessa ou revisão e situação (Analisado, Novo, Alterado · reanalisado, Fora da análise) |

Cada seção mostra o número de campos e de pendentes. O campo sem fonte aparece como "Pendente", com o motivo.

## 4. Dashboard

Cabeçalho: arquivo da planilha, revisão, REIDI e data da extração. Seletor: Projeto, Trecho 1, Trecho 2.

| Bloco | Conteúdo |
|---|---|
| Indicadores financeiros | Cinco cartões: venda do contrato, custo total, margem bruta (com o alvo de 16%), BDI, impostos |
| Fluxo de caixa mensal | Barras de custo e de venda por mês, em R$ milhões, e o saldo acumulado (venda − custo), em destaque quando negativo |
| Indicadores unitários | Tabela com custo e venda: projeto por km, serviços preliminares por km, fundações por torre, montagem por tonelada, lançamento de cabos por km. Nota fixa sobre a regra de fundações |
| Canteiros | Custo, venda e participação |
| KPIs de atividade | Tabela: atividade, quantidade, equipes, período, produção por equipe por mês, custo unitário, venda unitária, para fundações, montagem, lançamento e grampeação. Nota fixa com a fórmula |
| Histograma mensal | Barras empilhadas de pessoas por fase (preliminares, fundações, montagem, lançamento, indiretos), total por mês, e tabela de equipamentos por mês. Nota de origem: abas `H{n}` e `HT`, em quantidade |

## 5. Cotações

- Cabeçalho com o número de PDFs e de fornecedores, a regra de comparação (preço + impostos + frete, por unidade do material) e a data da consulta.
- **Associações para confirmar:** cada item incerto mostra o texto da cotação e o material proposto, com os botões "Confirmar" e "Não é o mesmo".
- **Lista de materiais** à esquerda; ao escolher um, a **tabela de ranking**: posição, fornecedor, preço, impostos, frete, base de comparação e observações. Fornecedor que não cotou aparece como "Não cotado". Clicar numa linha abre a página do PDF de origem.
- **Total por fornecedor:** itens cotados, total na base, validade e avisos (total parcial, validade vencida).

## 6. Consulta

- **Filtros** à esquerda, em listas de seleção, e a caixa "Só revisões vigentes", marcada por padrão.
- **Botão de idioma** que alterna a resposta entre português e espanhol.
- **Conversa:** pergunta, resposta com chamadas numeradas, trecho citado no idioma original quando houver, e as citações como botões que abrem o painel de origem.
- **Resposta sem fonte:** selo "Informação não encontrada na base".

## 7. Sistema de design Broadsheet

| Item | Valor |
|---|---|
| Fonte | Source Serif 4, em títulos e texto |
| Fundo e texto | `#f3f2f2` e `#201e1d` |
| Destaques | Ciano `#0088b0` (principal) e magenta `#d6006c` (alertas e meses críticos), cada um com escala de 100 a 900 |
| Ícones | Phosphor, peso duotone |
| Raio e densidade | 2 px; densidade 1,25 |
| Layout | Alinhado à esquerda, sem caixas nem divisórias entre seções |
| Regra | Cores, fontes e espaçamentos sempre pelas variáveis de `styles.css`; nunca valores fixos |

A implementação em Angular deve usar a folha `styles.css` do protótipo como fonte das variáveis.

## 8. Telas complementares

O protótipo original não cobria parte do workflow. Essas telas foram prototipadas em 27/11/2026 no arquivo `Prototipagem/RAG Ofertas - telas complementares.html`, com a mesma folha de estilos e o mesmo painel de origem. É um arquivo HTML simples, sem React, que abre direto no navegador. Os dados são fictícios.

| Tela | Passo do workflow | Conteúdo |
|---|---|---|
| Oportunidades | 1 a 3 | Pasta raiz registrada, último inventário (novos, alterados, removidos, fora da análise), andamento da análise, aviso da carga inicial do `base.json`; lista com busca e filtro, situação no Controle de Ofertas, situação da análise, planilha vigente e ação (Abrir, Reanalisar, Analisar, Indicar) |
| Planilha vigente | 2 | Versões do "Calculo LT" na pasta, com data de modificação, tamanho e revisão; escolha da vigente; indicação das versões com e sem REIDI; conferência da extração (linhas, abas lidas, erros de fórmula, identificação divergente, extensão, recálculo) |
| Montar proposta | 6 a 8 | Três passos: templates de PT e PC; planilha de preços, cronograma e histograma; pasta de destino e nomes dos arquivos. Depois, arquivos complementares com o efeito de cada um na proposta e o botão de nova revisão; revisões entregues segundo o Controle de Ofertas |
| Fichas | 6 | Abas 06.06A, B e C. Campos com fonte ligados ao painel de origem; campos de julgamento em branco, marcados como preenchimento manual; riscos propostos com origem e impacto; texto em espanhol |
| Análise do RFP | 4 e 7 | Três abas: matriz de exigências (categoria, fonte, atendimento ou desvio, lista de questionamentos); riscos (responsável, limite, fonte); comparação entre remessas (documentos novos, removidos e alterados, com o trecho antes e depois e o efeito na proposta) |

Decisões de desenho tomadas nestas telas, a confirmar:

- A lista de oportunidades é a página inicial; a navegação entre as quatro páginas do protótipo original aparece depois de abrir uma oportunidade.
- A ficha 06.06C só fica disponível quando o Controle de Ofertas registra a oferta como contratada.
- A matriz de exigências classifica cada item como "Atende", "Desvio" ou "A esclarecer", comparando com a planilha de custo.
- A tela "Montar proposta" não aparece para oportunidades que já têm proposta entregue.

Conferência feita: as cinco telas foram abertas em navegador a 1.360 px e a 420 px de largura, sem erro de script e sem rolagem horizontal. A fonte Source Serif 4 e os ícones Phosphor vêm de endereços externos que estavam bloqueados no ambiente de conferência, então a aparência com a fonte e os ícones corretos não foi vista.

## 9. Diferenças em relação às especificações

| Tema | Protótipo | Especificação antes do protótipo | Ajuste feito |
|---|---|---|---|
| Vento | Rajada máxima média mensal | "Vento", sem definir a medida | Especificação passa a usar rajada máxima média |
| Clima | Meses críticos destacados e comentário cruzando com o cronograma | Só comparação com a aba `Precip` | Acrescentados; a comparação com `Precip` foi mantida e não tem tela |
| Origem dos valores | Painel lateral único para todas as páginas | Requisito de fonte em cada capacidade | Criada a capacidade `app-shell` com o painel |
| Margem | Mostra o alvo de 16% ao lado | Sem alvo | Acrescentado; o alvo vem da planilha (aba `K`) e, na falta dele, vale 16% |
| Cotações | Clique na linha abre a página do PDF | Sem esse detalhe | Acrescentado |
