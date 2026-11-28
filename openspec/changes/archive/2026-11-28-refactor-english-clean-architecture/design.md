# Design

## Context

Backend (NestJS, ESM), frontend (Angular) e pacote de planilhas (CommonJS) usam identificadores em português, e os serviços do backend misturam regra, SQL e sistema de arquivos. O pacote reexporta o código copiado do painel atual (`src/lib`, sem edição) e o código novo da extração (`src/extracao`) pelo mesmo `index.ts`, então nomes novos não podem colidir com os de `src/lib`.

## Goals / Non-Goals

**Goals:**
- Código em inglês, com nomes que um desenvolvedor de fora do projeto entende.
- Backend em camadas, com regras de domínio puras e testáveis sem banco.
- Contratos explícitos entre pacote, backend e frontend (este documento), para refazer as três partes em paralelo.

**Non-Goals:**
- Mudar regras, telas ou textos para o usuário.
- Editar `packages/*/src/lib` (comparação por SHA-256 com a origem, ver `ORIGEM.md`).
- Traduzir dados: rótulos da planilha (espanhol), situações do Controle de Ofertas (`PRESENTADA CONTRATADA`…), nomes de abas da lista oficial (`Condutores`, `Travessias`), blocos e campos do `base.json`, nomes de pastas das propostas.

## Decisions

### Convenções

- TypeScript: `camelCase` para variáveis e funções, `PascalCase` para tipos e classes, `UPPER_SNAKE_CASE` para constantes de módulo; arquivos em `kebab-case` com sufixo do papel (`.use-case.ts`, `.repository.ts`, `.controller.ts`, `.dto.ts`, `.entity.ts`, `.port.ts`, `.module.ts`).
- Banco: `snake_case`, tabelas no singular. Palavras reservadas evitadas: `sort_order` (não `order`), `group_name` (não `group`), `data` ou `fields` (não `values`).
- JSON da API: `camelCase`. O repositório converte as linhas do banco em entidades; o controller devolve entidades ou DTOs, nunca linhas cruas.
- Comentários, mensagens de erro para o usuário, textos da interface e detalhes de ocorrência continuam em português.

### Renomeações de estrutura

| Antes | Depois |
|---|---|
| `packages/planilhas` (`@rag-ofertas/planilhas`) | `packages/spreadsheets` (`@rag-ofertas/spreadsheets`) |
| `packages/planilhas/src/extracao/*` | `packages/spreadsheets/src/extraction/*` |
| `packages/planilhas/mapas/calculo-lt.json` | `packages/spreadsheets/maps/calculo-lt.json` |
| `packages/planilhas/tests/planilha-sintetica.ts` | `packages/spreadsheets/tests/synthetic-workbook.ts` |
| `/dados/propostas`, `/dados/templates`, `/dados/saida` | `/data/proposals`, `/data/templates`, `/data/output` |
| `PASTA_PROPOSTAS_HOST`, `PASTA_TEMPLATES_HOST`, `PASTA_SAIDA_HOST` | `PROPOSALS_HOST_DIR`, `TEMPLATES_HOST_DIR`, `OUTPUT_HOST_DIR` |
| `PASTA_TEMPLATES`, `FILA_INTERVALO_MS`, `FILA_PRAZO_MIN` | `TEMPLATES_DIR`, `QUEUE_POLL_INTERVAL_MS`, `QUEUE_LOCK_TIMEOUT_MIN` |

As pastas locais `data/propostas` e `data/saida` (fora do git) não são renomeadas pelo sistema: o `.env` aponta para elas.

### Backend em camadas

```
backend/src/
  main.ts, worker.ts, app.module.ts, worker.module.ts
  config/                      app-config.ts (leitura do ambiente), config.module.ts
  shared/
    database/                  database.ts (pool, transação), migrate.ts, database.module.ts
    queue/
      domain/                  task.ts (entidade, situações)
      application/             task-queue.port.ts
      infrastructure/          pg-task-queue.ts, task-worker.ts
      queue.module.ts
  modules/
    inventory/
      domain/                  folder-name.ts, file-path.ts, cost-scope.ts, analysis-status.ts, entidades
      application/             ports (repositórios, file-scanner), casos de uso: register-root-folder, run-inventory,
                               list-opportunities, get-opportunity, list-files, get-cost-study, select-current-cost-study
      infrastructure/          pg-*.repository.ts, fs-file-scanner.ts, fs-file-hasher.ts
      presentation/            controllers e DTOs
      inventory.module.ts
    cost-extraction/
      domain/                  extraction-summary.ts (resumo de conferência), entidades
      application/             ports (extraction repository, workbook extractor), casos de uso: request-extraction,
                               run-extraction, get-extraction-review, load-initial-base
      infrastructure/          pg-extraction.repository.ts, spreadsheet-workbook-extractor.ts, cli/load-initial-base.ts
      presentation/
      cost-extraction.module.ts
    offer-control/
      domain/                  offer-result.ts, matching.ts (ligação e revisão vigente), entidades
      application/             ports, casos de uso: import-offer-control, get-opportunity-offer-control, list-unmatched-records
      infrastructure/          pg-offer-control.repository.ts, offer-control-workbook-reader.ts, fs-offer-control-files.ts
      presentation/
      offer-control.module.ts
  health/                      health.controller.ts
```

Regras: `domain` não importa nada fora do domínio (nem NestJS, nem `pg`, nem `node:fs`); `application` importa `domain` e as próprias portas; `infrastructure` implementa as portas; `presentation` chama casos de uso. A ligação das portas às implementações fica no `*.module.ts` (tokens de injeção). Testes em `backend/test/` espelham a estrutura (`test/modules/inventory/...`), com os testes de domínio sem banco.

### Pacote de planilhas: API pública nova

O que o backend usa do pacote (nomes que não colidem com `src/lib`):

```ts
// leitor (src/extraction/reader.ts)
type CellContent = string | number | boolean;
interface Cell { r: number; c: number; v: CellContent; error?: string }
interface ReadLimits { rows: number; cols: number }
class Sheet { name; maxRow; add(c); cell(r, c); value(r, c); text(r, c); number(r, c); row(r); rows();
  find(labels, { column?, fromRow?, toRow?, exact? }): Cell | null }
interface WorkbookReader { sheetNames: string[]; calcMode: string | null;
  read(request: Record<string, ReadLimits>): Record<string, Sheet>;
  readStream(name: string, maxCol: number, onRow: (r: number, cells: Cell[]) => boolean | void): boolean }
function openWorkbookReader(source: string | Uint8Array): WorkbookReader;
function columnLetter(n: number): string; function columnNumber(letters: string): number;
function cellAddress(r: number, c: number): string; function parseCellAddress(a: string): { r: number; c: number };
function normalizeLabel(s: string): string; function isFormulaErrorText(v: unknown): boolean;
function serialToIsoDate(v: unknown): string | null;

// mapa e extração (src/extraction/extraction-map.ts, extract-cost-workbook.ts)
const EXTRACTION_MAP_PATH: string;
function loadExtractionMap(path?: string): ExtractionMap;
function validateExtractionMap(map: ExtractionMap): string[];
function extractCostWorkbook(source: string | Uint8Array, options?: { map?: ExtractionMap;
  folder?: { client?: string | null; code?: string | null; category?: string | null } }): WorkbookExtraction;
```

`folder.category` usa os valores novos (`'auction_study'` para estudos de leilão).

Resultado da extração (src/extraction/model.ts):

```ts
type ExtractedValue = number | string | null;
type ExtractionCategory = 'identification' | 'lines' | 'summary' | 'services' | 'schedule' | 'histogram' | 'disbursement'
  | 'financial' | 'crews' | 'engineering' | 'risks';
type FindingKind = 'formula_error' | 'missing_sheet' | 'sheet_by_alias' | 'missing_label' | 'position_mismatch'
  | 'length_mismatch' | 'identification_mismatch' | 'warning';
interface Finding { kind: FindingKind; sheet: string | null; cell?: string; detail: string; expected?: string; found?: string }
interface Indicator { category; sheet: string; line: number | null; group: string; key: string; value: ExtractedValue;
  unit?: string; source: string | null; error?: string }
interface MonthlyValue { number: number | null; date: string | null; value: number | null; error?: string }
interface TableRow { category; sheet; line: number | null; table: string; order: number; section: string | null;
  kind: 'item' | 'group' | 'subtotal' | 'total' | 'section'; name: string; group: string | null; subgroup: string | null;
  values: Record<string, ExtractedValue>; source: Record<string, string>; errors?: Record<string, string>;
  months?: MonthlyValue[]; monthsSource?: string }
interface TransmissionLine { number: number; voltageKv: number | null; name: string; lengthKm: number | null;
  datosLengthKm: number | null; lengthSource: string | null; states: { state: string; share: number | null }[];
  sheets: Record<string, string | null>; source: Record<string, string> }
interface ScheduleActivity { sheet; line: number; order; section; group; subgroup; name; unit; quantity: number;
  crews: number; startMonth: number | null; endMonth: number | null; source: Record<string, string> }
interface HistogramSeries { sheet; line: number | null; block: string; order; code: string | null; name; unit;
  months: MonthlyValue[]; source: string; nameSource: string }
interface CrewItem { kind: 'labor' | 'equipment' | 'fixed_cost'; order; code: number | null; name; quantity: number | null;
  values: Record<string, ExtractedValue>; source: Record<string, string>; errors?: Record<string, string> }
interface Crew { number: number; description: string; people: number; roles: number; source: Record<string, string>; items: CrewItem[] }
interface TechnicalDatum { sheet; line: number | null; group; key; value: ExtractedValue; unit?: string; source: string | null; error?: string }
interface SheetSummary { expected: string[]; read: string[]; missing: string[]; byAlias: { official: string; actual: string }[] }
interface WorkbookExtraction { map: { model: string; version: string }; sheetCount: number; calcMode: string | null;
  lines: TransmissionLine[]; fields: Indicator[]; rows: TableRow[]; schedule: ScheduleActivity[]; histogram: HistogramSeries[];
  crews: Crew[]; technicalData: TechnicalDatum[]; sheets: SheetSummary; findings: Finding[]; durationMs: number }
```

Ajuda de teste (`tests/synthetic-workbook.ts`): `buildWorkbook(sheets: Record<string, SheetFixture>, opts?: { calcMode?: string }): Uint8Array`, `type SheetFixture = Record<string, FixtureValue>`, `type FixtureValue = number | string | { error: string }`, `datosSheet(lines: [number, number, string, number][]): SheetFixture`.

### Mapa de extração: esquema e chaves

Versão do mapa: `2.0.0` (as chaves mudam; extrações antigas não são reaproveitadas).

Esquema do JSON: `model`, `version`, `description`, `series`, `maxLines`, `sheets[]`. Por aba: `sheet`, `aliases`, `category`, `description`, `required`, `limits {rows, cols}`, `read ('memory' | 'stream')`, `fields`, `tables`, `lineTables`, `matrices`, `monthlySeries`, `extractor ('schedule' | 'crews' | 'soils' | 'insulator_strings')`, `params`. Âncora: `label`, `column`, `exact`, `offset`, `after`, `address`. Campo: âncora + `key`, `valueColumn`, `type ('number' | 'text' | 'date')`, `unit`, `description`. Tabela: `key`, `start`, `end`, `maxRows`, `labelColumn`, `columns`, `textFields`, `sections {column, labels}`, `subtotals`, `totals`, `groups {emptyColumn, codeColumn, topLevelCodes}`, `months {numbers, dates, firstColumn, maxMonths}`. Tabela por linha: `key`, `header`, `lineColumn`, `columns`, `textFields`, `namedColumns [{from, to, nameRow, groupRow, prefix, unit}]`. Matriz: `key`, `header`, `columns ('lineNumber' | 'text')`, `fromColumn`, `summaryColumn`, `subColumns`, `rows [âncora + key]`, `fixedRows [{key, offset}]`, `list {offset, indexColumn, labelColumn}`, `labelColumn`, `type`. Série mensal: `key`, `months`, `titleColumn`, `labelColumn`, `codeColumn`, `blocks [{key, title}]`, `unit`, `total {key, name, blocks, fallback}`, `warnEmptyBlocks`, `checkIndirectStaff {sheet, header, quantityColumn, block}`.

Chaves (antes → depois):

| Aba | Chaves |
|---|---|
| Info&Cond | leilao→auction, projeto→project, cliente→client, data_oferta→offer_date, data_leilao→auction_date, data_inicio_cronograma→schedule_start_date, data_operacao→operation_date, capex_aneel→aneel_capex, rap_maxima→max_annual_revenue, ultima_revisao→last_revision, data_modificacao_declarada→declared_modified_date |
| Datos (tabela linhas→lines) | tensao_kv→voltage_kv, nome→name, extensao_refinada_km→refined_length_km, extensao_relatorio_km→report_length_km, extensao_eleita_km→chosen_length_km, uf_1→state_1, uf_1_fracao→state_1_share, uf_2→state_2, uf_2_fracao→state_2_share |
| RT, R{n} (tabela grupos_custo→cost_groups) | custo_neto→net_cost, custo_impostos→tax_inclusive_cost, faturamento_direto→direct_billing, custo_elecnor→elecnor_cost, custo_sobressalentes→spare_parts_cost, venda→sale, venda_sem_seguros→sale_without_insurance |
| RT (campos) | cliente→client, extensao_km→length_km, custo_km_suprimento→supply_cost_per_km, venda_km_suprimento→supply_sale_per_km, custo_km_servicos→services_cost_per_km, venda_km_servicos→services_sale_per_km, custo_km_total→total_cost_per_km, venda_km_total→total_sale_per_km, pct_garantias→guarantees_pct, pct_seguros→insurance_pct, pct_s_producao→production_pct, pct_idde→idde_pct, pct_risco_pais→country_risk_pct, pct_financeiros→financial_pct, pct_contingencias→contingency_pct, pct_estruturas→overhead_pct, pct_margem_espanha→spain_margin_pct, pct_impostos→taxes_pct, pct_total_sobre_venda→total_on_sale_pct, fator_k→k_factor, venda_contrato→contract_sale, beneficio_liquido→net_profit, reidi→reidi |
| R{n} (campos) | extensao_km→length_km, tensao_kv→voltage_kv, circuitos→circuits, condutores_por_fase→conductors_per_phase, tipo_condutor→conductor_type, torres→towers, pct_estaiadas→guyed_pct, peso_torres_t_resumo→summary_tower_weight_t, vao_medio_m→average_span_m, custo_km_total→total_cost_per_km, venda_km_total→total_sale_per_km, rateado_obra_civil_torre→allocated_civil_per_tower, rateado_montagem_t→allocated_erection_per_t, rateado_lancamento_km→allocated_stringing_per_km, obra_civil_km→civil_per_km, obra_civil_torre→civil_per_tower, montagem_km→erection_per_km, montagem_t→erection_per_t, lancamento_km→stringing_per_km, acessos_limpeza_km→access_clearing_per_km, venda_contrato→contract_sale |
| S{n} (tabela atividades→activities) | codigo→code, unidade→unit, quantidade→quantity, custo_unitario→unit_cost, custo_total→total_cost, por_km→per_km, por_torre→per_tower, nome_normalizado→normalized_name, unidade_normalizada→normalized_unit, quantidade_normalizada→normalized_quantity, custo_normalizado→normalized_cost, venda→sale |
| CR{n} | escala→scale, dias_por_unidade→days_per_unit, extensao_km→length_km, torres→towers; parâmetros: linhaInicial→firstRow, colunas {equipe→crew, secao→section, nome→name, inicio→start, fim→end, unidade→unit, quantidade→quantity, duracao→duration, custoUnitario→unitCost}, prefixoCustoUnitario→unitCostPrefix, ignorarSecoes→ignoredSections |
| HT, H{n} | série histograma→histogram; blocos pessoal_direto→direct_staff, equipamentos→equipment, pessoal_indireto→indirect_staff, mao_de_obra_atividade→labor_by_activity; total total_mao_de_obra→total_labor; unidade quantidade→quantity |
| DT, D{n} | tabela itens→items (custo_neto→net_cost, custo_difal→difal_cost, custo_total→total_cost, venda_neta→net_sale, venda_difal→difal_sale, venda_iss→iss_sale, venda_total→total_sale); tabela totais→totals (total→total) |
| Risk{n} | custo_base→base_cost, impacto_ponderado_total_pct→total_weighted_impact_pct, extra_custo_total→total_extra_cost; tabela riscos→risks (situacao→situation, riscos_perceptiveis→perceived_risks, consideracao→consideration, impacto_custo_pct→cost_impact_pct, classe→rating, ponderacao→weighting, impacto_ponderado→weighted_impact, extra_custo→extra_cost, extra_custo_pct→extra_cost_pct) |
| BDI | venda_contrato→contract_sale, faturamento_edb→edb_billing, custo_faturamento_direto→direct_billing_cost, custo_edb→edb_cost, impostos_servicos(_pct)→service_taxes(_pct), custo_sem_estrutura→cost_without_overhead, margem_bruta(_pct)→gross_margin(_pct), custo_total_brasil→brazil_total_cost, bai_brasil(_pct)→brazil_ebt(_pct), ir_brasil→brazil_income_tax, lucro_liquido_brasil(_pct)→brazil_net_profit(_pct), custo_total_espanha→spain_total_cost, custo_total_projeto→project_total_cost, bai→ebt, impostos_totais(_pct)→total_taxes(_pct), bdi_final(_pct)→final_bdi(_pct) |
| K (matriz coeficientes→coefficients) | garantias→guarantees, seguros→insurance, s_producao→production, idde→idde, risco_pais→country_risk, financeiros→financial, contingencias→contingency, estruturas→overhead, margem_alvo→target_margin, margem_liquida_espanha→spain_net_margin, impostos_fatura→invoice_taxes, margem_bruta_fd→gross_margin_direct_billing, margem_bruta_edb→gross_margin_edb, coeficiente_venda_fd→sale_coefficient_direct_billing, coeficiente_venda_edb→sale_coefficient_edb |
| DesEquipos | seções mao_de_obra→labor, equipamento→equipment, custo_fixo→fixed_cost; colunas codigo→code, nome→name, quantidade→quantity, salario→salary, alimentacao→meals, alojamento→lodging, saude→health, folgas→days_off, aluguel→rent, combustivel→fuel, manutencao→maintenance (sufixos _dia→_per_day, _total_dia→_total_per_day), tipo→type, custo_unitario→unit_cost, mobilizacao_qtd→mobilization_qty, mobilizacao_total→mobilization_total, anual_qtd→annual_qty, anual_total→annual_total, desmobilizacao_qtd→demobilization_qty, desmobilizacao_total→demobilization_total |
| Condutores | tabela condutores→conductors: nome→name, toneladas_total→total_tons, condutor_principal→main_conductor, circuitos→circuits, cabos_por_fase→cables_per_phase; prefixos toneladas→tons, sobressalentes_t→spare_tons |
| CG | tabela para_raios→shield_wires: nome→name; prefixos km→km, sobressalentes_km→spare_km |
| Torres | tabela torres→towers: nome→name, estaiadas→guyed, autoportantes→self_supporting, suspensao→suspension, ancoragem→dead_end, total→total, peso_estaiadas_t→guyed_weight_t, peso_autoportantes_t→self_supporting_weight_t, peso_total_t→total_weight_t, extensao_km→length_km, vao_medio_m→average_span_m, t_por_km→tons_per_km, torres_por_km→towers_per_km |
| Cadenas | grupo cadeias→insulator_strings; chaves `cadeia|<tipo>|condutor|numero_condutores|numero_isoladores|tipo_isolador|quantidade_total` → `string|<tipo>|conductor|conductor_count|insulator_count|insulator_type|total_quantity`; `torre|<t>|quantidade|tipo` → `tower|<t>|quantity|type` |
| Suelos | grupo solos→soils; total_torres→total_towers; `item n|solo|fundacao|estrutura|percentual|torres` → `item n|soil|foundation|structure|share|towers` |
| Fundaciones, Accesos, Limpieza | tabelas fundacoes→foundations (prefixo volume), acessos→access (total_km, prefixo km), limpeza→clearing (prefixos ha, km) |
| Travessias, Canteiros, Precip | custo_por_travessia→cost_per_crossing; matriz travessias→crossings (km, tipo→type); canteiros→site_camps (quantidade→quantity, mobilizacao→mobilization, custo_mensal→monthly_cost, desmobilizacao→demobilization; linhas tipo→type, total→total); chuva→rainfall |

### Valores enumerados

| Conceito | Antes | Depois |
|---|---|---|
| Categoria da oportunidade | proposta, estudo_leilao, fora_do_padrao | proposal, auction_study, non_standard |
| Situação da análise da oportunidade | nao_analisada, em_analise, com_alteracoes, analisada | not_analyzed, analyzing, changed, analyzed |
| Estado do arquivo | novo, inalterado, alterado, removido | new, unchanged, changed, removed |
| Situação do arquivo na análise | a_analisar, analisado, fora_da_analise, apenas_nuvem | pending, analyzed, out_of_scope, cloud_only |
| Tarefa | pendente, em_execucao, concluida, falhou, cancelada | pending, running, completed, failed, cancelled |
| Inventário | em_andamento, concluido, falhou | running, completed, failed |
| Papel na indicação do estudo de custo | vigente, variante | current, variant |
| REIDI | com_reidi, sem_reidi | with_reidi, without_reidi |
| Extração | em_andamento, concluida, falhou, substituida | running, completed, failed, superseded |
| Origem da extração | planilha, base.json | workbook, base_json |
| Resultado da oferta | ganha, perdida, encerrada, em_andamento | won, lost, closed, in_progress |
| Identificação na conferência | confere, divergente, sem_comparacao | matches, mismatch, not_compared |
| Tipos de tarefa | inventariar_pasta, analisar_arquivo, extrair_planilha_custo | inventory_root_folder, analyze_file, extract_cost_workbook |

Os blocos do `base.json` (`ofertas`, `linhas`, `histogramas`, `producao`, `solos`) são nomes da fonte e ficam como estão.

### Esquema do banco (migrações reescritas)

| Antes | Depois |
|---|---|
| tarefa (tipo, carga, chave, situacao, tentativas, max_tentativas, disponivel_em, bloqueada_ate, iniciada_em, concluida_em, resultado, erro, criada_em) | task (type, payload, key, status, attempts, max_attempts, available_at, locked_until, started_at, finished_at, result, error, created_at) |
| migracao (nome, aplicada_em) | schema_migration (name, applied_at) |
| pasta_raiz (caminho, nome, somente_leitura, registrada_em) | root_folder (path, name, read_only, registered_at) |
| oportunidade (pasta_raiz_id, pasta, categoria, codigo, tipo, cliente, empreendimento, criada_em, removida_em) | opportunity (root_folder_id, folder, category, code, project_type, client, project, created_at, removed_at) |
| inventario (…, oportunidades, arquivos, novos, alterados, inalterados, removidos, fora_da_analise, apenas_nuvem, encaminhados, erros, erro) | inventory (root_folder_id, task_id, status, started_at, finished_at, opportunities, files, added, changed, unchanged, removed, out_of_scope, cloud_only, queued, errors, error) |
| arquivo (…, caminho, nome, extensao, tamanho, modificado_em, hash, secao, remessa_data, revisao, estado, situacao, analisado_*, criado_em, atualizado_em, removido_em) | file (opportunity_id, path, name, extension, size, modified_at, hash, section, delivery_date, revision, state, analysis_status, analyzed_at, analyzed_size, analyzed_modified_at, analyzed_hash, created_at, updated_at, removed_at) |
| arquivo_evento | file_event (inventory_id, file_id, state, size_before, modified_before, queued, recorded_at) |
| estudo_custo_vigente (oportunidade_id, escopo, arquivo_id, papel, reidi, indicado_em) | cost_study_selection (opportunity_id, scope, file_id, role, reidi, selected_at) |
| extracao (origem, oportunidade_id, pasta, escopo, arquivo_*, mapa_versao, tarefa_id, situacao, base_chave, base_erro_calculo, substituida_por, substituida_em, modo_calculo, abas_no_arquivo, abas, resumo, iniciada_em, concluida_em, duracao_ms, erro) | extraction (source, opportunity_id, folder, scope, file_id, file_name, file_path, file_size, file_modified_at, file_hash, map_version, task_id, status, base_key, base_calc_error, superseded_by, superseded_at, calc_mode, sheet_count, sheets, summary, started_at, finished_at, duration_ms, error) |
| carga_inicial_registro (bloco, indice, linha, dados, origem) | initial_load_record (extraction_id, block, position, line, data, source) |
| extracao_linha | extraction_line (extraction_id, number, voltage_kv, name, length_km, datos_length_km, length_source, states, sheets, source) |
| extracao_grupo_custo | extraction_cost_group (extraction_id, line, sheet, sort_order, section, kind, name, net_cost, tax_inclusive_cost, direct_billing, elecnor_cost, spare_parts_cost, sale, sale_without_insurance, source, errors) |
| extracao_atividade | extraction_activity (extraction_id, line, sheet, sort_order, kind, code, group_name, subgroup, name, unit, quantity, unit_cost, total_cost, per_km, per_tower, sale, fields, source, errors) |
| extracao_cronograma | extraction_schedule (extraction_id, line, sheet, sort_order, section, group_name, subgroup, name, unit, quantity, crews, start_month, end_month, source) |
| extracao_histograma | extraction_histogram (extraction_id, line, sheet, block, sort_order, code, name, unit, months, source, name_source) |
| extracao_desembolso | extraction_disbursement (extraction_id, line, sheet, table_key, sort_order, section, kind, name, fields, months, source, months_source, errors) |
| extracao_indicador / extracao_financeiro (visão) | extraction_indicator (extraction_id, category, sheet, line, group_name, key, number_value, text_value, unit, source, error) / extraction_financial (visão) |
| extracao_equipe, extracao_equipe_item | extraction_crew (extraction_id, number, description, people, roles, source), extraction_crew_item (crew_id, kind, sort_order, code, name, quantity, fields, source, errors) |
| extracao_dado_tecnico | extraction_technical_datum (extraction_id, sheet, line, group_name, key, number_value, text_value, unit, source, error) |
| extracao_ocorrencia | extraction_finding (extraction_id, kind, sheet, cell, detail, expected, found) |
| extracao_risco | extraction_risk (extraction_id, line, sheet, sort_order, category, name, situation, perceived_risks, consideration, cost_impact_pct, rating, weighting, weighted_impact, extra_cost, extra_cost_pct, fields, source, errors) |
| controle_importacao | offer_control_import (file_name, file_path, file_size, file_modified_at, file_hash, name_date, imported_at, records, added, updated, unchanged, missing, columns, repeated_headers) |
| controle_registro | offer_control_record (key, year, code_text, code_number, code_suffix, area, client, project, delivery_date, delivery_date_text, presentation_year, estimated_value, value_text, notes, status, current_flag, row_number, source, import_id, present, created_at, updated_at) |

As migrações ficam com os mesmos números e nomes em inglês (`0001_task_queue.sql`, `0002_inventory.sql`, `0003_cost_study_selection.sql`, `0004_cost_extraction.sql`, `0005_extraction_risks_length.sql`, `0006_offer_control.sql`).

### API (rotas e JSON)

Prefixo `/api`. Mensagens de erro continuam em português.

| Antes | Depois |
|---|---|
| GET /saude | GET /health |
| GET, POST /pastas; POST, GET /pastas/:id/inventarios | GET, POST /root-folders; POST, GET /root-folders/:id/inventories |
| GET /oportunidades, /oportunidades/:id, /oportunidades/:id/arquivos?removidos= | GET /opportunities, /opportunities/:id, /opportunities/:id/files?includeRemoved= |
| GET /oportunidades/:id/estudo-custo; PUT …/estudo-custo/vigente | GET /opportunities/:id/cost-study; PUT …/cost-study/selection |
| GET, POST /oportunidades/:id/extracao | GET, POST /opportunities/:id/extraction |
| GET /oportunidades/:id/controle | GET /opportunities/:id/offer-control |
| GET /controle/arquivos, GET, POST /controle/importacoes, GET /controle/sem-oportunidade?ano=, GET /controle/registros/:id | GET /offer-control/files, GET, POST /offer-control/imports, GET /offer-control/unmatched?year=, GET /offer-control/records/:id |
| GET /arquivos/:id/conteudo | GET /files/:id/content |
| GET /tarefas/:id | GET /tasks/:id |

Tipos do JSON (contrato do frontend, `frontend/src/app/core/api/api.types.ts`):

```ts
type OpportunityCategory = 'proposal' | 'auction_study' | 'non_standard';
type AnalysisStatus = 'not_analyzed' | 'analyzing' | 'changed' | 'analyzed';
type FileState = 'new' | 'unchanged' | 'changed' | 'removed';
type FileAnalysisStatus = 'pending' | 'analyzed' | 'out_of_scope' | 'cloud_only';
type Reidi = 'with_reidi' | 'without_reidi';
type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

interface Inventory { id: string; status: 'running' | 'completed' | 'failed'; startedAt: string; finishedAt: string | null;
  opportunities: number; files: number; added: number; changed: number; unchanged: number; removed: number;
  outOfScope: number; cloudOnly: number; queued: number; errors: { path: string; error: string }[]; error: string | null }
interface TaskSummary { id: string; type?: string; status: TaskStatus; attempts: number; error: string | null; createdAt: string; startedAt: string | null }
interface Task extends TaskSummary { payload: unknown; key: string | null; maxAttempts: number; finishedAt: string | null; result: unknown }
interface RootFolder { id: string; path: string; name: string; readOnly: boolean; registeredAt: string; opportunities: number;
  lastInventory: Inventory | null; lastTask: TaskSummary | null }
interface RegisterRootFolderResult { rootFolder: RootFolder; task: TaskSummary; alreadyRegistered: boolean }   // POST /root-folders {path}
interface EnqueueResult { task: TaskSummary; created: boolean }                                                 // POST /root-folders/:id/inventories
interface CostStudySelectionSummary { scope: string; role: 'current' | 'variant'; reidi: Reidi | null; fileId: string; name: string; revision: string | null }
interface Opportunity { id: string; folder: string; category: OpportunityCategory; code: string | null; projectType: string | null;
  client: string | null; project: string | null; rootFolderId: string; rootFolder: string; files: number; analyzed: number;
  pending: number; changedPending: number; outOfScope: number; cloudOnly: number; lastAnalysisAt: string | null; running: number;
  selections: CostStudySelectionSummary[]; analysisStatus: AnalysisStatus; costVersions: number }
interface OpportunityFile { id: string; path: string; name: string; extension: string; size: number; modifiedAt: string;
  section: string | null; deliveryDate: string | null; revision: string | null; state: FileState; analysisStatus: FileAnalysisStatus;
  analyzedAt: string | null; removedAt: string | null }
interface CostVersion { id: string; path: string; name: string; size: number; modifiedAt: string; revision: string | null;
  folder: string; superseded: boolean; reference: boolean }
interface CostScope { scope: string; versions: CostVersion[]; selection: CostStudySelectionSummary[] }
interface CostStudy { opportunity: Opportunity; scopes: CostScope[] }
interface CostStudySelectionInput { scope: string; current: { fileId: string; reidi: Reidi | null };
  variant?: { fileId: string; reidi: Reidi } | null }                                                         // PUT …/cost-study/selection → CostStudy

type ExtractionStatus = 'running' | 'completed' | 'failed' | 'superseded';
interface ExtractionSummary { lines: { number: number; voltageKv: number | null; name: string; lengthKm: number | null;
    lengthSource: string | null; source: string | null }[];
  totalLengthKm: number | null; voltagesKv: number[]; linesSource: string | null;
  sheets: { expected: number; read: number; missing: string[]; byAlias: { official: string; actual: string }[]; series: number[] };
  formulaErrors: { total: number; bySheet: Record<string, number>; byType: Record<string, number> };
  identification: { status: 'matches' | 'mismatch' | 'not_compared'; details: string[] };
  length: { mismatches: { sheet: string; cell: string | null; detail: string }[] };
  positionMismatches: { sheet: string; expected: string | null; found: string | null; detail: string }[];
  missingLabels: number; warnings: string[]; risks: number;
  recalculation: { mode: string | null; confirmable: false; message: string } }
interface ExtractionRecord { id: string; status: ExtractionStatus; fileId: string; fileName: string; filePath: string | null;
  fileSize: number; fileModifiedAt: string; mapVersion: string; startedAt: string; finishedAt: string | null; durationMs: number | null;
  error: string | null; calcMode: string | null; sheetCount: number | null; summary: ExtractionSummary | null; isCurrent: boolean }
interface ExtractionFinding { kind: string; sheet: string | null; cell: string | null; detail: string; expected: string | null; found: string | null }
interface ExtractionReview { scope: string; selection: CostStudySelectionSummary | null; extraction: ExtractionRecord | null;
  task: { id: string; status: TaskStatus; attempts: number; error: string | null } | null; findings: ExtractionFinding[];
  initialLoad: { id: string; status: ExtractionStatus; fileName: string; baseCalcError: boolean | null; supersededAt: string | null }[];
  history: { id: string; status: ExtractionStatus; fileName: string; fileModifiedAt: string | null; mapVersion: string | null;
    startedAt: string; finishedAt: string | null; error: string | null }[] }                                   // GET /opportunities/:id/extraction?scope=
// POST /opportunities/:id/extraction {scope?, force?} → { task: { id, status }, created }

type OfferResult = 'won' | 'lost' | 'closed' | 'in_progress';
interface OfferControlRecord { id: string; key: string; year: number; codeText: string | null; codeNumber: number | null;
  codeSuffix: string | null; area: string | null; client: string | null; project: string | null; deliveryDate: string | null;
  deliveryDateText: string | null; presentationYear: number | null; estimatedValue: number | null; valueText: string | null;
  notes: string | null; status: string | null; currentFlag: number | null; rowNumber: number; source: string; present: boolean }
interface OpportunityOfferControl { opportunity: { id: string; folder: string; code: string | null; category: OpportunityCategory };
  lastImport: { id: string; fileName: string; importedAt: string; records: number } | null;
  scopes: { scope: string; codes: string[]; revisions: OfferControlRecord[]; current: OfferControlRecord | null;
    result: OfferResult | null; warning: string | null; ambiguous: { codes: string[] } | null; noRecord: boolean }[] }
// POST /offer-control/imports {path?} → { import: { id, fileName, records, added, updated, unchanged, missing }, columns, headerRow, repeatedHeaders }
// GET /offer-control/files → { name, path, nameDate }[]; GET /offer-control/unmatched?year= → { total, ambiguous, records }
```

### Frontend

Estrutura: `core/api` (cliente HTTP e tipos do contrato), `core/layout` (cabeçalho, oportunidade atual), `core/source-panel` (painel de origem: `Source`, `SourcePanelService`, diretiva `[appSource]`), `features/opportunities` (lista), `features/opportunity` (página e visão geral), `features/cost-workbook` (tela Planilha vigente, seleção e conferência da extração), `shared/formatting` (formatos e rótulos em português dos valores enumerados). Rotas da aplicação em inglês (`/opportunities`, `/opportunities/:id`, `/opportunities/:id/cost-workbook`); textos da tela sem mudança.

### Execução em paralelo

Três frentes independentes, com este documento como contrato: pacote (`packages/spreadsheets/**`, `package.json` da raiz e `package-lock.json`), frontend (`frontend/**`) e backend com infraestrutura e documentação (`backend/**`, `docker-compose.yml`, `.env.example`, `.dockerignore`, `README.md`, `CLAUDE.md`, `docs/**`). A integração é conferida pela suíte completa e pela execução no Docker.

## Risks / Trade-offs

- Recriar o banco de desenvolvimento apaga inventário, indicações de vigente, extrações e importação do controle → refazer pelos fluxos normais (registrar pasta, indicar vigentes, extrair, importar); as indicações dos pilotos estão documentadas.
- Mudança grande de uma vez → a suíte de testes (pacote, backend, frontend) e a execução no Docker são a conferência; os testes passam a usar os nomes novos sem perder casos.
- `.env` local com nomes antigos → o compose falha cedo, com variável ausente; o `.env` é atualizado junto.
