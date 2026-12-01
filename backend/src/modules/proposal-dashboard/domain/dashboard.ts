// Dashboard-resumo da proposta: indicadores calculados a partir da extração da planilha vigente, no projeto e por
// linha, cada um com a célula ou a fórmula e as origens; indisponível, com o motivo, quando falta dado ou o
// denominador é zero. Origem de cada indicador: docs/mapeamento-calculo-lt.md, seção 4.
import { calculated, cellRange, fmtNumber, workbookSource, type FieldSource, type WorkbookRef } from '../../../shared/domain/value-source.js';

export interface CostGroup { line: number | null; name: string; kind: string; netCost: number | null; sale: number | null; source: Record<string, string>; errors: Record<string, string> | null }
export interface Datum { sheet: string; line: number | null; key: string; value: number | string | null; source: string | null; error: string | null }
export interface Activity { line: number; group: string | null; subgroup: string | null; name: string; unit: string | null; quantity: number | null; totalCost: number | null; sale: number | null; kind: string; source: Record<string, string> }
export interface ScheduleRow { line: number; sheet: string; section: string; group: string; subgroup: string; name: string; unit: string; quantity: number; crews: number; startMonth: number | null; endMonth: number | null; source: Record<string, string> }
export interface MonthValue { number: number; date: string | null; value: number | null }
export interface DisbursementRow { line: number | null; section: string | null; name: string; total: number | null; totalSource: string | null; months: MonthValue[]; monthsSource: string | null }
export interface HistogramRow { line: number | null; block: string; name: string; months: MonthValue[]; source: string }
export interface LineRef { number: number; name: string; lengthKm: number | null; lengthSource: string | null }

export interface DashboardData {
  workbook: WorkbookRef;
  lines: LineRef[];
  groups: CostGroup[];
  indicators: Datum[];
  towers: Datum[];
  activities: Activity[];
  schedule: ScheduleRow[];
  disbursement: DisbursementRow[];
  histogram: HistogramRow[];
}

export interface Indicator {
  key: string; label: string; value: number | null; display: string; status: 'ok' | 'unavailable'; reason: string | null; source: FieldSource | null; note?: string | null;
}

export const DEFAULT_TARGET_MARGIN = 0.16;

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const fixed = (v: number, d: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

/** "R$ 510,0 mi", "R$ 1,04 mi", "R$ 242 mil", "R$ 5.611". */
export function money(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e7) return `R$ ${fixed(v / 1e6, 1)} mi`;
  if (a >= 1e6) return `R$ ${fixed(v / 1e6, 2)} mi`;
  if (a >= 1e4) return `R$ ${fmtNumber(v / 1e3, 0)} mil`;
  return `R$ ${fmtNumber(v, 0)}`;
}
export const pct = (v: number) => `${fixed(v * 100, 1)}%`;

const unavailable = (key: string, label: string, reason: string): Indicator => ({ key, label, value: null, display: 'Indisponível', status: 'unavailable', reason, source: null });

/** Termo de um cálculo: valor lido de uma célula (ou já calculado), com a origem. */
interface Term { name: string; value: number | null; display: string; source: FieldSource | null; error?: string | null }


/** Cálculo de uma visão: o projeto (linha nula, abas RT, HT, DT) ou uma linha n (R{n}, S{n}, H{n}, D{n}). */
class ViewBuilder {
  constructor(private readonly d: DashboardData, private readonly line: number | null) {}

  get label() { return this.line === null ? 'Projeto' : `Linha ${this.line}`; }
  private sheetOf(base: 'R' | 'H' | 'D') { return this.line === null ? `${base}T` : `${base}${this.line}`; }
  private lines() { return this.line === null ? this.d.lines : this.d.lines.filter((l) => l.number === this.line); }

  private cell(title: string, _value: number, display: string, ref: string | null | undefined): FieldSource {
    return workbookSource(this.d.workbook, title, display, ref ?? '');
  }

  private ind(sheet: string, key: string, line: number | null = null) {
    return this.d.indicators.find((i) => i.sheet === sheet && i.key === key && i.line === line) ?? null;
  }

  private group(name: string) {
    return this.d.groups.find((g) => g.line === this.line && norm(g.name) === norm(name)) ?? null;
  }

  /** Termo a partir de uma célula numérica; erro de fórmula ou vazio viram termo sem valor. */
  private term(name: string, title: string, value: unknown, ref: string | null | undefined, fmt: (v: number) => string, error?: string | null): Term {
    if (!isNum(value)) return { name, value: null, display: error ? `erro ${error}` : 'vazio', source: null, error: error ?? 'vazio' };
    const display = fmt(value);
    return { name, value, display, source: this.cell(title, value, display, ref) };
  }

  /** Indicador lido direto de uma célula. */
  private direct(key: string, label: string, t: Term, missing: string, note?: string | null): Indicator {
    if (t.value === null) return unavailable(key, label, t.error && t.error !== 'vazio' ? `${missing}: erro de fórmula ${t.error}` : missing);
    return { key, label, value: t.value, display: t.display, status: 'ok', reason: null, source: t.source ? { ...t.source, title: label } : null, note: note ?? null };
  }

  /** Indicador calculado: numerador ÷ denominador, com os dois termos e as origens. */
  private ratio(key: string, label: string, num: Term, den: Term, fmt: (v: number) => string, formula: string): Indicator {
    if (num.value === null) return unavailable(key, label, `${num.name}: ${num.error === 'vazio' ? 'não consta na planilha' : `erro de fórmula ${num.error}`}`);
    if (den.value === null || den.value === 0) return unavailable(key, label, `${den.name} ${den.value === 0 ? 'igual a zero' : 'não registrado'}`);
    const v = num.value / den.value;
    const display = fmt(v);
    return { key, label, value: v, display, status: 'ok', reason: null, source: calculated(label, display, formula, [num, den].map((t) => ({ name: t.name, value: t.display, source: t.source! }))) };
  }

  /** Soma de termos (por exemplo, torres das linhas), como termo calculado. */
  private sum(name: string, terms: Term[], fmt: (v: number) => string): Term {
    const ok = terms.filter((t) => t.value !== null);
    if (!ok.length) return { name, value: null, display: 'vazio', source: null, error: 'vazio' };
    const v = ok.reduce((s, t) => s + t.value!, 0);
    const display = fmt(v);
    if (ok.length === 1) return { ...ok[0], name };
    return { name, value: v, display, source: calculated(name, display, ok.map((t) => t.name).join(' + '), ok.map((t) => ({ name: t.name, value: t.display, source: t.source! }))) };
  }

  /* ---------- denominadores ---------- */

  km(): Term {
    if (this.line === null) {
      const i = this.ind('RT', 'length_km');
      return this.term('Extensão (RT)', 'Extensão do projeto', i?.value, i?.source, (v) => `${fmtNumber(v, 1)} km`, i?.error);
    }
    const l = this.lines()[0];
    return this.term(`Extensão L${this.line}`, `Extensão da linha ${this.line}`, l?.lengthKm, l?.lengthSource, (v) => `${fmtNumber(v, 1)} km`);
  }

  private torres(key: 'total' | 'total_weight_t', name: string, fmt: (v: number) => string): Term {
    const terms = this.lines().map((l) => {
      const t = this.d.towers.find((x) => x.line === l.number && x.key === key);
      return this.term(`${name} L${l.number}`, `${name} da linha ${l.number}`, t?.value, t?.source, fmt, t?.error);
    });
    return this.sum(this.line === null ? `${name} (soma das linhas)` : `${name} L${this.line}`, terms, fmt);
  }
  towers(): Term { return this.torres('total', 'Torres', (v) => `${fmtNumber(v, 0)} torres`); }
  weight(): Term { return this.torres('total_weight_t', 'Peso das torres', (v) => `${fmtNumber(v, 0)} t`); }

  private groupTerm(name: string, column: 'netCost' | 'sale', label: string): Term {
    const g = this.group(name);
    const ref = g?.source[column === 'netCost' ? 'net_cost' : 'sale'];
    const err = g?.errors?.[column === 'netCost' ? 'net_cost' : 'sale'] ?? null;
    return this.term(`${label} (${this.sheetOf('R')} "${name}")`, `${label} · ${this.label}`, g?.[column], ref, money, err);
  }

  /* ---------- blocos ---------- */

  financial(): Indicator[] {
    const out: Indicator[] = [];
    if (this.line === null) {
      const s = this.ind('BDI', 'contract_sale');
      out.push(s && isNum(s.value)
        ? this.direct('sale', 'Venda do contrato', this.term('Venda', 'Venda do contrato', s.value, s.source, money), 'venda não consta em BDI', 'com impostos')
        : this.direct('sale', 'Venda do contrato', this.groupTerm('TOTAL EPC', 'sale', 'Venda'), 'venda não consta em BDI nem em RT', 'com impostos'));
    } else {
      out.push(this.direct('sale', 'Venda do contrato', this.groupTerm('TOTAL EPC', 'sale', 'Venda'), `venda não consta em R${this.line}`, 'com impostos'));
    }
    out.push(this.direct('cost', 'Custo total', this.groupTerm('TOTAL EPC', 'netCost', 'Custo'), `custo não consta em ${this.sheetOf('R')}`, 'custo neto, sem impostos'));

    const target = this.ind('K', 'target_margin', this.line);
    const hasTarget = target && isNum(target.value) && !target.error;
    const targetNote = hasTarget ? `alvo ${pct(target!.value as number)} (K)` : `alvo ${pct(DEFAULT_TARGET_MARGIN)} (padrão)`;
    if (this.line === null) {
      const m = this.ind('BDI', 'gross_margin_pct');
      out.push(this.direct('margin', 'Margem bruta', this.term('Margem bruta', 'Margem bruta', m?.value, m?.source, pct, m?.error), 'margem bruta não consta em BDI', `da aba BDI · ${targetNote}`));
    } else {
      out.push({ ...unavailable('margin', 'Margem bruta', 'só no projeto (aba BDI)'), note: targetNote });
    }
    out.push(hasTarget
      ? this.direct('target_margin', 'Margem-alvo', this.term('Margem-alvo', 'Margem-alvo (MARGEN ESPAÑA)', target!.value, target!.source, pct), '')
      : { key: 'target_margin', label: 'Margem-alvo', value: DEFAULT_TARGET_MARGIN, display: pct(DEFAULT_TARGET_MARGIN), status: 'ok', reason: null, source: null,
        note: target?.error ? `padrão: a célula da planilha (${target.source}) está com erro ${target.error}` : 'padrão: a planilha não traz a margem-alvo' });
    if (this.line === null) {
      const b = this.ind('BDI', 'final_bdi_pct'), bv = this.ind('BDI', 'final_bdi');
      out.push(this.direct('bdi', 'BDI', this.term('BDI final', 'BDI final', b?.value, b?.source, pct, b?.error), 'BDI final não consta em BDI', isNum(bv?.value) ? `final · ${money(bv!.value as number)}` : 'final'));
      const t = this.ind('BDI', 'service_taxes'), tp = this.ind('BDI', 'service_taxes_pct');
      out.push(this.direct('taxes', 'Impostos', this.term('Impostos', 'Impostos (ISS…) da aba BDI', t?.value, t?.source, money, t?.error), 'impostos não constam em BDI', isNum(tp?.value) ? `${pct(tp!.value as number)} da venda` : null));
    } else {
      out.push(unavailable('bdi', 'BDI', 'só no projeto (aba BDI)'), unavailable('taxes', 'Impostos', 'só no projeto (aba BDI)'));
    }
    return out;
  }

  cashFlow() {
    const rows = this.d.disbursement.filter((r) => r.line === this.line);
    const pick = (section: string) => rows.find((r) => norm(r.section) === section && norm(r.name) === 'TOTAL');
    const cost = pick('COSTE'), sale = pick('VENTA');
    const sheet = this.sheetOf('D');
    if (!cost || !sale || !isNum(cost.total) || !isNum(sale.total)) return { status: 'unavailable' as const, reason: `quadro de custo e venda totais não encontrado em ${sheet}`, months: [], source: null };
    const byNumber = new Map(sale.months.map((m) => [m.number, m.value]));
    const all = cost.months.map((m) => ({ number: m.number, date: m.date, cost: (m.value ?? 0) * cost.total!, sale: (byNumber.get(m.number) ?? 0) * sale.total! }));
    const used = all.map((m, i) => (m.cost || m.sale ? i : -1)).filter((i) => i >= 0);
    const slice = used.length ? all.slice(used[0], used[used.length - 1] + 1) : [];
    let acc = 0;
    const months = slice.map((m) => { acc += m.sale - m.cost; return { ...m, balance: acc }; });
    const source = calculated(`Fluxo de caixa · ${this.label}`, `${months.length} meses`, 'mês = fração desembolsada no mês × total; saldo = soma de venda − custo', [
      { name: 'Custo total', value: money(cost.total), source: this.cell('Custo total desembolsado', cost.total, money(cost.total), cost.totalSource) },
      { name: 'Fração mensal do custo', value: `${cost.months.length} meses`, source: this.cell('Fração mensal do custo', 0, '', cost.monthsSource) },
      { name: 'Venda total', value: money(sale.total), source: this.cell('Venda total desembolsada', sale.total, money(sale.total), sale.totalSource) },
      { name: 'Fração mensal da venda', value: `${sale.months.length} meses`, source: this.cell('Fração mensal da venda', 0, '', sale.monthsSource) },
    ]);
    return { status: 'ok' as const, reason: null, months, source };
  }

  unit(): { key: string; label: string; unit: string; cost: Indicator; sale: Indicator }[] {
    const km = this.km(), towers = this.towers(), weight = this.weight();
    const rs = this.sheetOf('R');
    const perKm = (v: number) => money(v);
    const out: { key: string; label: string; unit: string; cost: Indicator; sale: Indicator }[] = [];

    // Projeto por km: "TOTAL (incl. IMPUESTOS)" de RT ou R{n}, colunas G e H.
    const c = this.ind(rs, 'total_cost_per_km', this.line), s = this.ind(rs, 'total_sale_per_km', this.line);
    out.push({ key: 'project_per_km', label: 'Projeto', unit: 'por km',
      cost: this.direct('project_per_km_cost', 'Projeto por km · custo', this.term('Custo por km', 'Custo por km', c?.value, c?.source, perKm, c?.error), `custo por km não consta em ${rs}`),
      sale: this.direct('project_per_km_sale', 'Projeto por km · venda', this.term('Venda por km', 'Venda por km', s?.value, s?.source, perKm, s?.error), `venda por km não consta em ${rs}`) });

    out.push({ key: 'preliminary_per_km', label: 'Serviços preliminares', unit: 'por km',
      cost: this.ratio('preliminary_per_km_cost', 'Preliminares por km · custo', this.groupTerm('PRELIMINARES', 'netCost', 'Custo de preliminares'), km, perKm, 'custo de preliminares ÷ extensão'),
      sale: this.ratio('preliminary_per_km_sale', 'Preliminares por km · venda', this.groupTerm('PRELIMINARES', 'sale', 'Venda de preliminares'), km, perKm, 'venda de preliminares ÷ extensão') });

    // Fundações: só os grupos "FUNDACIONES TIPO …" de S{n}, sem acessos nem limpeza de faixa.
    const fund = (column: 'totalCost' | 'sale', label: string) => this.sum(`${label} de fundações`, this.lines().map((l) => {
      const items = this.d.activities.filter((a) => a.line === l.number && a.kind === 'item' && norm(a.subgroup).startsWith('FUNDACIONES TIPO'));
      if (!items.length) return { name: `${label} L${l.number}`, value: null, display: 'vazio', source: null, error: 'vazio' } as Term;
      const v = items.reduce((acc, a) => acc + (a[column] ?? 0), 0);
      const ref = cellRange(items.map((a) => a.source[column === 'totalCost' ? 'total_cost' : 'sale']));
      return this.term(`${label} de fundações S${l.number}`, `${label} de fundações · linha ${l.number}`, v, ref, money);
    }), money);
    out.push({ key: 'foundations_per_tower', label: 'Fundações', unit: 'por torre',
      cost: this.ratio('foundations_per_tower_cost', 'Fundações por torre · custo', fund('totalCost', 'Custo'), towers, money, 'custo dos grupos de fundações ÷ torres'),
      sale: this.ratio('foundations_per_tower_sale', 'Fundações por torre · venda', fund('sale', 'Venda'), towers, money, 'venda dos grupos de fundações ÷ torres') });

    // Montagem por tonelada: custo de R{n} "Montaje/ton" (decisão de 28/11/2026); no projeto, RT ÷ peso.
    const erection = this.ind(rs, 'erection_per_t', this.line);
    out.push({ key: 'erection_per_t', label: 'Montagem', unit: 'por tonelada',
      cost: this.line === null
        ? this.ratio('erection_per_t_cost', 'Montagem por tonelada · custo', this.groupTerm('MONTAJE TORRES', 'netCost', 'Custo de montagem'), weight, money, 'custo de montagem ÷ peso das torres')
        : this.direct('erection_per_t_cost', 'Montagem por tonelada · custo', this.term('Montaje/ton', 'Montaje/ton', erection?.value, erection?.source, money, erection?.error), `"Montaje/ton" não consta em ${rs}`),
      sale: this.ratio('erection_per_t_sale', 'Montagem por tonelada · venda', this.groupTerm('MONTAJE TORRES', 'sale', 'Venda de montagem'), weight, money, 'venda de montagem ÷ peso das torres') });

    const stringing = this.ind(rs, 'stringing_per_km', this.line);
    out.push({ key: 'stringing_per_km', label: 'Lançamento de cabos', unit: 'por km',
      cost: this.line === null
        ? this.ratio('stringing_per_km_cost', 'Lançamento por km · custo', this.groupTerm('TENDIDO', 'netCost', 'Custo de lançamento'), km, money, 'custo de lançamento ÷ extensão')
        : this.direct('stringing_per_km_cost', 'Lançamento por km · custo', this.term('Tendido/km', 'Tendido/km', stringing?.value, stringing?.source, money, stringing?.error), `"Tendido/km" não consta em ${rs}`),
      sale: this.ratio('stringing_per_km_sale', 'Lançamento por km · venda', this.groupTerm('TENDIDO', 'sale', 'Venda de lançamento'), km, money, 'venda de lançamento ÷ extensão') });
    return out;
  }

  siteCamps(): Indicator[] {
    const cost = this.groupTerm('PATIOS Y ALMACENES', 'netCost', 'Custo de canteiros');
    const sale = this.groupTerm('PATIOS Y ALMACENES', 'sale', 'Venda de canteiros');
    const services = this.groupTerm('SUBTOTAL SERVICIOS', 'sale', 'Venda de serviços');
    return [
      this.direct('site_camps_cost', 'Custo', cost, 'canteiros não constam em ' + this.sheetOf('R')),
      this.direct('site_camps_sale', 'Venda', sale, 'canteiros não constam em ' + this.sheetOf('R')),
      this.ratio('site_camps_share', 'Participação', sale, services, pct, 'venda de canteiros ÷ venda do subtotal de serviços'),
    ];
  }

  kpis() {
    const lineNumbers = new Set(this.lines().map((l) => l.number));
    const family = (r: ScheduleRow): 'foundations' | 'erection' | 'stringing' | 'clamping' | null => {
      const g = norm(r.group), s = norm(r.section), n = norm(r.name);
      if (n.includes('ENGRAPADO')) return 'clamping';
      if (n.includes('LANZAMIENTO DE CONDUCTOR')) return 'stringing';
      if (g === 'FUNDACIONES' || g.startsWith('FUNDACIONES ')) return 'foundations';
      if (s.startsWith('MONTAJE') && !g.startsWith('TRANSPORTE') && !g.startsWith('REVISION')) return 'erection';
      return null;
    };
    return this.d.schedule.filter((r) => lineNumbers.has(r.line)).flatMap((r) => {
      const fam = family(r);
      if (!fam) return [];
      const items = this.d.activities.filter((a) => a.line === r.line && a.kind === 'item');
      const match = items.find((a) => norm(a.name) === norm(r.name))
        ?? (fam === 'clamping' ? items.find((a) => norm(a.name).includes('ENGRAPADO')) : fam === 'stringing' ? items.find((a) => norm(a.name).includes('LANZAMIENTO DE CONDUCTOR')) : undefined);
      const months = r.startMonth !== null && r.endMonth !== null ? Math.round(r.endMonth) - Math.round(r.startMonth) + 1 : null;
      const label = `${r.name} · L${r.line}`;
      const qty = this.term('Quantidade', `Quantidade · ${label}`, r.quantity, r.source.quantity, (v) => `${fmtNumber(v, 1)} ${r.unit}`);
      let production: Indicator;
      if (!r.crews) production = unavailable('production', 'Produção por equipe', 'sem equipe no cronograma');
      else if (!months || months <= 0) production = unavailable('production', 'Produção por equipe', 'sem meses de início e fim no cronograma');
      else {
        const v = r.quantity / (r.crews * months);
        const display = `${fmtNumber(v, 1)} ${r.unit}/equipe/mês`;
        production = { key: 'production', label: 'Produção por equipe', value: v, display, status: 'ok', reason: null,
          source: calculated(`Produção · ${label}`, display, 'quantidade ÷ (equipes × meses)', [
            { name: 'Quantidade', value: qty.display, source: qty.source! },
            { name: 'Equipes', value: String(r.crews), source: this.cell(`Equipes · ${label}`, r.crews, String(r.crews), r.source.crews) },
            { name: 'Mês de início', value: `M${r.startMonth}`, source: this.cell(`Início · ${label}`, r.startMonth!, `M${r.startMonth}`, r.source.startMonth) },
            { name: 'Mês de fim', value: `M${r.endMonth}`, source: this.cell(`Fim · ${label}`, r.endMonth!, `M${r.endMonth}`, r.source.endMonth) },
          ]) };
      }
      const unitOf = match?.unit ?? '';
      const per = (column: 'totalCost' | 'sale', title: string): Indicator => {
        if (!match) return unavailable(column, title, `sem correspondência em S${r.line}`);
        const num = this.term(column === 'totalCost' ? 'Custo total' : 'Venda', `${title} · ${match.name}`, match[column], match.source[column === 'totalCost' ? 'total_cost' : 'sale'], money);
        const den = this.term('Quantidade', `Quantidade · ${match.name}`, match.quantity, match.source.quantity, (v) => `${fmtNumber(v, 1)} ${unitOf}`);
        return this.ratio(column, title, num, den, (v) => `${money(v)}/${unitOf}`, `${column === 'totalCost' ? 'custo' : 'venda'} da atividade em S${r.line} ÷ quantidade`);
      };
      return [{
        line: r.line, family: fam, name: r.name, unit: r.unit, quantity: r.quantity, crews: r.crews, startMonth: r.startMonth, endMonth: r.endMonth, months,
        matched: match?.name ?? null, production, unitCost: per('totalCost', 'Custo unitário'), unitSale: per('sale', 'Venda unitária'),
      }];
    });
  }

  histogramView() {
    const rows = this.d.histogram.filter((h) => h.line === this.line);
    const sheet = this.sheetOf('H');
    const phases = rows.filter((h) => h.block === 'labor_by_activity' && !/^total/i.test(h.name));
    const total = rows.find((h) => h.block === 'total_labor') ?? null;
    const equipment = rows.filter((h) => h.block === 'equipment' && h.months.some((m) => (m.value ?? 0) > 0));
    const series = [...phases, ...(total ? [total] : []), ...equipment];
    const n = Math.max(0, ...series.map((s) => s.months.length));
    const used = Array.from({ length: n }, (_, i) => i).filter((i) => series.some((s) => (s.months[i]?.value ?? 0) > 0));
    if (!used.length) return { status: 'unavailable' as const, reason: `histograma vazio em ${sheet}`, months: [], phases: [], total: null, equipment: [], unit: 'pessoas e equipamentos (quantidade)' };
    const [a, b] = [used[0], used[used.length - 1]];
    const ref = series[0].months;
    const months = ref.slice(a, b + 1).map((m) => ({ number: m.number, date: m.date }));
    const values = (s: HistogramRow) => s.months.slice(a, b + 1).map((m) => (isNum(m.value) ? m.value : 0));
    const src = (title: string, s: HistogramRow) => this.cell(title, 0, '', s.source);
    return {
      status: 'ok' as const, reason: null, months, unit: 'pessoas e equipamentos (quantidade)',
      phases: phases.map((p) => ({ name: p.name, values: values(p), source: src(`Pessoas · ${p.name} · ${this.label}`, p) })),
      total: total ? { name: total.name, values: values(total), source: src(`Total de mão de obra · ${this.label}`, total) } : null,
      equipment: equipment.map((e) => ({ name: e.name, values: values(e), source: src(`Equipamentos · ${e.name} · ${this.label}`, e) })),
    };
  }
}

/** Visões do dashboard: o projeto e cada linha, com todos os blocos calculados. */
export function buildDashboard(d: DashboardData) {
  const views = [null, ...d.lines.map((l) => l.number)].map((line) => {
    const v = new ViewBuilder(d, line);
    return {
      key: line === null ? 'project' : `line-${line}`, line, label: v.label,
      name: line === null ? null : d.lines.find((l) => l.number === line)?.name ?? null,
      financial: v.financial(), cashFlow: v.cashFlow(), unit: v.unit(), siteCamps: v.siteCamps(), kpis: v.kpis(), histogram: v.histogramView(),
    };
  });
  return { views };
}
