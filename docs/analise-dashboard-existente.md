# Análise do dashboard existente (`lt-ofertas-dashboard`)

**Data:** 26/11/2026 · **Pasta:** `C:\Users\wilerson.rufino\Desktop\DEV\lt-ofertas-dashboard` · **Base lida:** `CLAUDE.md`, `package.json`, lista de arquivos e cinco das doze especificações OpenSpec (extração, custos unitários, KPIs do dashboard, KPIs de produção, métricas temporais). O código-fonte não foi lido linha a linha, e o arquivo `.env.local` não foi aberto.

## 1. O que é

Painel de KPIs das Ofertas Brasil, versão 2.0.0, em React 19 com TypeScript e Vite, publicado na Vercel. É ele que gera o `base.json`.

- **Sem servidor:** as planilhas são lidas no navegador, num Web Worker, e a base é gravada pelo próprio navegador numa pasta compartilhada do Google Drive.
- **Regra de segurança do projeto:** a base (preços e margens) nunca vai para o deploy, e nenhum dado é enviado a serviços externos.
- **Especificado em OpenSpec:** 12 capacidades em `openspec/specs/`, 7 mudanças arquivadas e 4 em aberto, entre elas `agente-consultas`.
- **Testado:** 17 arquivos de teste e uma base de referência com 44 ofertas, 77 LTs e 43 histogramas, usada para garantir que a extração não muda de resultado.

## 2. O que pode ser reaproveitado

| Parte | Arquivos | Reaproveitamento |
|---|---|---|
| Leitor de planilhas | `src/lib/xlsxlite.ts` | Lê só as abas necessárias, descompactando apenas os XML usados. É o que permite abrir planilhas de 15 a 50 MB no navegador |
| Extração | `src/lib/extract.ts`, `model.ts`, `scan.ts` | Registro da oferta, revisão e série, data de entrega, custos unitários, histograma, cronograma, solos |
| Regras de KPI | `src/lib/producao.ts`, `solos.ts`, `histograma.ts`, `recursos.ts`, `stats.ts` | Funções puras, sem dependência de React |
| Testes e base de referência | `tests/` | Servem de especificação executável para qualquer reescrita |
| Especificações | `openspec/specs/` | Definições já aprovadas dos indicadores |
| Componentes de tela | `src/components/` | Em React; precisam ser refeitos em Angular |

Todo o código reaproveitável está em TypeScript. Ele roda em Angular e em Node sem alteração; em Python teria de ser reescrito.

## 3. Definições de indicadores já em uso

- **Abas lidas:** `Info&Cond`, `RT`, `BDI`, `Resumen`, `Ratios coste`, `HT`, `Datos`, `Suelos` e `CR1` a `CR10`.
- **Margem:** (venda − custo total) ÷ venda. Margem-alvo de referência: 16%. Alerta abaixo de 12%.
- **Custos unitários por LT**, da aba `Ratios coste`: supressão (R$/km), civil (R$/torre), montagem (R$/t), lançamento (R$/km). Isso confirma o significado dos campos `sup`, `civ`, `mon` e `lan` da base.
- **Revisão e série:** revisão pelo sufixo `Rn` do nome do arquivo; uma versão por oferta, mantendo a planilha modificada por último.
- **Data de entrega:** data da subpasta de `5 - Proposta Entregue`, ou a data de modificação da planilha.
- **Histograma:** aba `HT`, pessoas por atividade e quantidade por tipo de equipamento, por mês.
- **KPIs de produção:** ver seção 4.

## 4. O bloco `fin` e os KPIs de produção

O bloco `fin`, que ficou decidido ignorar, é o **avanço financeiro mensal das cinco macroatividades** da aba `CRn` (colunas AR a CY), em mil R$. O painel atual depende dele para os KPIs de produção:

- avanço físico do mês = quantidade da macroatividade × percentual do avanço financeiro no mês;
- KPI da LT = quantidade ÷ número de meses com avanço (por exemplo, 627 torres ÷ 8 meses = 78,4 torres por mês no Lote 04, LT 1);
- pico = maior avanço físico num mês.

A especificação nova usa outra definição: quantidade ÷ (equipes × meses do período das equipes). As duas dão números diferentes. Se o `fin` for ignorado, os KPIs de macroatividade do painel atual não podem ser reproduzidos.

## 5. Diferenças em relação às decisões do novo sistema

| Tema | Painel atual | Novo sistema (decidido) |
|---|---|---|
| Margem | (venda − custo total) ÷ venda | Margem bruta da aba `BDI` |
| Civil por torre | Obra civil completa (`Ratios coste`) | Só fundações |
| Peso das torres | Aba `Resumen` | Aba `Torres` |
| Servidor | Nenhum; tudo no navegador | Backend e banco de dados em Docker |
| Dados fora da empresa | Proibido | Modelo de linguagem em nuvem liberado no desenvolvimento |
| Frontend | React | Angular |

As três primeiras linhas farão os números do novo dashboard diferirem dos do painel atual para a mesma oferta.

## 6. Impacto na escolha da stack

A recomendação anterior de backend em Python partia da premissa de que a leitura das planilhas seria escrita do zero. Com um extrator em TypeScript já pronto e testado, há duas opções:

| | A. Backend em TypeScript (NestJS) | B. Backend em Python (FastAPI) |
|---|---|---|
| Extração das planilhas | Reaproveita o código e os testes atuais | Reescrever; os testes atuais servem de gabarito |
| Linguagens no projeto | Uma, com o Angular | Duas |
| Estrutura | NestJS tem a mesma organização do Angular (módulos, injeção de dependência) | Independente do frontend |
| DOCX com formatação preservada, PDF digitalizado | Bibliotecas mais fracas; exige mais código próprio | Bibliotecas maduras |
| Abas ainda não lidas (`DesEquipos`, `S{n}`, `R{n}`, `DT`, `K`) | Estender o extrator atual | Escrever junto com o resto |

A opção A reduz o risco na parte já resolvida (planilhas) e aumenta na parte nova (montagem de proposta em DOCX). A opção B faz o contrário.

## 7. Decisões (26/11/2026)

- **Backend:** NestJS (opção A), reaproveitando a biblioteca de extração e os testes do painel atual.
- **KPI de produção:** vale quantidade ÷ (equipes × meses). O bloco `fin` continua ignorado; os KPIs de macroatividade do painel atual não serão reproduzidos.
- **Números diferentes do painel atual:** confirmado para margem, fundações por torre e peso das torres.
- **Regra de dados do painel atual:** não se aplica ao novo projeto.
