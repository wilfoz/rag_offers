// Mapa de campos da proposta: valor de cada marcador dos templates, com a fonte no formato do painel de origem.
// Campos da página do projeto (cliente, empreendimento, estados, municípios, data-base) vêm já com a fonte; os da
// linha vêm da planilha vigente; o que não tem fonte fica pendente, com o motivo.
import { calculated, fmtNumber, workbookSource, type FieldSource, type WorkbookRef } from '../../../shared/domain/value-source.js';
import type { CellDatum, PageField, WorkbookData } from '../../project-page/domain/page-fields.js';

export interface AssemblyField { key: string; label: string; value: string | null; reason: string | null; source: FieldSource | null }

/** Campos de um documento: os comuns, os da tabela de características por linha e os da tabela de preços. */
export interface FillInput {
  common: AssemblyField[];
  lines: { number: number; fields: AssemblyField[] }[];
  prices: { lines: { number: number; fields: AssemblyField[] }[]; total: AssemblyField[] };
}

/** Uso de um marcador no documento montado: preenchido com a fonte ou pendente com o motivo. */
export interface FilledField { key: string; label: string; line: number | null; status: 'filled' | 'pending'; value: string | null; reason: string | null; source: FieldSource | null }

export interface FillResult { bytes: Uint8Array; fields: FilledField[]; leftovers: string[] }

export interface PriceSet { ref: WorkbookRef; reidi: 'with_reidi' | 'without_reidi'; how: string; lines: { number: number; sale: number | null; source: string | null }[]; total: { sale: number | null; source: string | null } }

export interface AssemblyData {
  opportunity: { id: string; folder: string; code: string | null; client: string | null; project: string | null; category: string };
  scope: string;
  revision: number;
  issueDate: Date;
  workbook: WorkbookData;
  /** Campos da página do projeto, já com a fonte. */
  page: PageField[];
  prices: { with: PriceSet | null; without: PriceSet | null; reason: { with: string | null; without: string | null } };
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WORDS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];
const BUNDLE: Record<number, string> = { 1: 'Simples', 2: 'Duplo', 3: 'Triplo', 4: 'Quádruplo', 6: 'Sêxtuplo', 8: 'Óctuplo' };

/** "06 (seis)" */
export const counted = (n: number) => `${String(n).padStart(2, '0')}${WORDS[n] ? ` (${WORDS[n]})` : ''}`;
const pad = (n: number) => String(n).padStart(2, '0');
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const money = (v: number) => `R$ ${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const ok = (key: string, label: string, value: string, source: FieldSource | null): AssemblyField => ({ key, label, value, reason: null, source });
const pending = (key: string, label: string, reason: string): AssemblyField => ({ key, label, value: null, reason, source: null });

/** Partes do nome da proposta: código, cliente e projeto, pela pasta ("2026-050 - LT - ENGIE - Asa Branca") ou pelo lote. */
export function proposalNameParts(d: Pick<AssemblyData, 'opportunity' | 'scope'>, client: string | null, project: string | null) {
  const parts = d.opportunity.folder.split(/\s+-\s+/);
  const code = d.opportunity.code ?? parts[0];
  const c = slug(client ?? d.opportunity.client ?? parts[2] ?? 'CLIENTE').toUpperCase();
  const p = slug(d.scope || (d.opportunity.project ?? parts[3] ?? project ?? 'PROJETO'));
  return { code, client: c, project: p };
}

/** Prefixo dos nomes dos arquivos e dos números de documento: "2026-050-LT-ENGIE-Asa-Branca". */
export function proposalBase(d: Pick<AssemblyData, 'opportunity' | 'scope'>, client: string | null, project: string | null): string {
  const n = proposalNameParts(d, client, project);
  return `${n.code}-LT-${n.client}-${n.project}`;
}

/** Campos comuns aos dois documentos. */
export function commonFields(d: AssemblyData): AssemblyField[] {
  const page = (k: string) => d.page.find((f) => f.key === k);
  const fromPage = (k: string, key: string, label: string, transform?: (v: string) => string | null): AssemblyField => {
    const f = page(k);
    if (!f || f.status !== 'filled' || !f.value) return pending(key, label, f?.reason ?? 'sem fonte na base');
    const v = transform ? transform(f.value) : f.value;
    return v ? ok(key, label, v, f.source ? { ...f.source, title: label, value: v } : null) : pending(key, label, `o valor encontrado ("${f.value.slice(0, 80)}") não traz o dado no formato do template`);
  };
  const client = page('client')?.value ?? null, project = page('project')?.value ?? null;
  const base = proposalBase(d, client, project);
  const folderSource = (label: string, value: string): FieldSource => ({ kind: 'document', title: label, value, file: { path: d.opportunity.folder }, location: 'nome da pasta da oportunidade e revisão gerada', excerpt: d.opportunity.folder });
  const rev = `R${d.revision}`;
  const date = d.issueDate;
  const dateShort = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  const dateLong = `${pad(date.getDate())} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
  const emission = (label: string, value: string): FieldSource => ({ kind: 'calculated', title: label, value, formula: 'data de emissão da minuta', terms: [{ name: 'Montagem', value: dateShort, source: folderSource('Montagem', dateShort) }] });
  const lines = d.workbook.lines;
  const linesList = lines.map((l) => `LT ${l.name}`).join('\n');
  return [
    ok('revision', 'Revisão', pad(d.revision), folderSource('Revisão', rev)),
    ok('issue_date', 'Data de emissão', dateShort, emission('Data de emissão', dateShort)),
    ok('issue_date_long', 'Data da carta', dateLong, emission('Data da carta', dateLong)),
    ok('proposal_number_pt', 'Número da Proposta Técnica', `${base}-PT-${rev}`, folderSource('Número da Proposta Técnica', `${base}-PT-${rev}`)),
    ok('proposal_number_pc', 'Número da Proposta Comercial', `${base}-PC-${rev}`, folderSource('Número da Proposta Comercial', `${base}-PC-${rev}`)),
    ok('document_number', 'Número do documento', base, folderSource('Número do documento', base)),
    ok('opportunity_code', 'Código da oportunidade', proposalNameParts(d, client, project).code, folderSource('Código da oportunidade', proposalNameParts(d, client, project).code)),
    fromPage('client', 'client', 'Cliente'),
    fromPage('client', 'recipient', 'Destinatário'),
    fromPage('project', 'project', 'Empreendimento'),
    fromPage('states', 'states', 'Estados'),
    fromPage('municipalities', 'municipalities', 'Municípios'),
    fromPage('price_base_date', 'price_base_date', 'Data-base de preços', (v) => {
      const m = new RegExp(`(${MONTHS.join('|')})\\s+(?:de\\s+)?(\\d{4})`, 'i').exec(v);
      return m ? `${m[1].toLowerCase()} de ${m[2]}` : null;
    }),
    lines.length
      ? ok('lines_list', 'Linhas de transmissão', linesList, calculated('Linhas de transmissão', linesList, 'nome de cada linha (Datos)',
        lines.map((l) => ({ name: `L${l.number}`, value: l.name, source: workbookSource(d.workbook.ref, `Linha ${l.number}`, l.name, l.source.name ?? 'Datos') }))))
      : pending('lines_list', 'Linhas de transmissão', 'planilha sem linhas na aba Datos'),
    pending('reference', 'Referência do cliente', 'referência do RFP: preenchimento manual'),
    pending('elaborated_by', 'Elaborado por', 'iniciais de quem elaborou: preenchimento manual'),
    pending('project_description', 'Descrição do empreendimento', 'descrição geral do empreendimento: preenchimento manual a partir do RFP'),
  ];
}

/** Campos da tabela de características de uma linha. */
export function lineFields(d: AssemblyData, line: number): AssemblyField[] {
  const wb = d.workbook;
  const l = wb.lines.find((x) => x.number === line)!;
  const tech = (sheet: string) => wb.technical.filter((x) => x.sheet === sheet && x.line === line);
  const get = (rows: CellDatum[], key: string) => rows.find((x) => x.key === key);
  const src = (label: string, value: string, ref: string | null | undefined) => workbookSource(wb.ref, `${label} · L${line}`, value, ref ?? '');
  const out: AssemblyField[] = [ok('line_name', 'Linha', `LT ${l.name}`, src('Linha', l.name, l.source.name))];
  out.push(l.lengthKm !== null ? ok('line_length', 'Extensão aproximada', `${fmtNumber(l.lengthKm, 1)} km`, src('Extensão', `${fmtNumber(l.lengthKm, 1)} km`, l.source.lengthKm ?? l.source.chosen_length_km))
    : pending('line_length', 'Extensão aproximada', 'extensão não preenchida'));

  const circuits = wb.indicators.find((i) => i.key === 'circuits' && i.line === line);
  const c = num(circuits?.value);
  out.push(c ? ok('circuit_type', 'Tipo de circuito', c === 1 ? 'Simples' : c === 2 ? 'Duplo' : `${c} circuitos`, src('Circuitos', String(c), circuits!.source))
    : pending('circuit_type', 'Tipo de circuito', 'nº de circuitos não consta em R{n}'));
  out.push(c ? ok('phases', 'Total de fases', counted(3 * c), calculated(`Total de fases · L${line}`, counted(3 * c), '3 fases × circuitos', [{ name: 'Circuitos', value: String(c), source: src('Circuitos', String(c), circuits!.source) }]))
    : pending('phases', 'Total de fases', 'nº de circuitos não consta em R{n}'));

  const cond = tech('Condutores');
  const main = get(cond, 'main_conductor'), perPhase = get(cond, 'cables_per_phase');
  out.push(main?.value ? ok('conductor', 'Tipo de cabo condutor', String(main.value), src('Cabo condutor', String(main.value), main.source)) : pending('conductor', 'Tipo de cabo condutor', 'cabo principal não consta em Condutores'));
  const n = num(perPhase?.value);
  out.push(n ? ok('cables_per_phase', 'Cabos por fase', `${counted(n)} cabo(s)`, src('Cabos por fase', String(n), perPhase!.source)) : pending('cables_per_phase', 'Cabos por fase', 'cabos por fase não constam em Condutores'));
  out.push(n && BUNDLE[n] ? ok('bundle', 'Tipo de feixe', BUNDLE[n], src('Cabos por fase', String(n), perPhase!.source)) : pending('bundle', 'Tipo de feixe', 'cabos por fase não constam em Condutores'));

  const cg = tech('CG').filter((x) => x.key.startsWith('km|') && (num(x.value) ?? 0) > 0);
  const cables = (groups: RegExp, key: string, label: string) => {
    const rows = cg.filter((x) => groups.test(x.key.split('|')[1] ?? ''));
    if (!rows.length) return pending(key, label, 'nenhum cabo com extensão na aba CG');
    const value = [...new Set(rows.map((x) => x.key.split('|').slice(2).join('|')))].join(' e ');
    return ok(key, label, value, calculated(`${label} · L${line}`, value, 'cabos com extensão na aba CG', rows.map((x) => ({ name: x.key.split('|').slice(1).join(' · '), value: `${fmtNumber(num(x.value)!, 1)} km`, source: src(label, `${fmtNumber(num(x.value)!, 1)} km`, x.source) }))));
  };
  out.push(cables(/^(ACERO|ALUMINIO)$/i, 'shield_wire', 'Cabo para-raios de aço e alumínio'), cables(/^OPGW$/i, 'opgw', 'Cabo para-raios de fibra'));

  const strings = wb.technical.filter((x) => x.sheet === 'Cadenas' && x.line === line && x.key.endsWith('|insulator_type') && typeof x.value === 'string' && x.value.trim());
  const typeName = (x: CellDatum) => x.key.split('|')[1];
  const listOf = (rows: CellDatum[], pick: (x: CellDatum) => string, key: string, label: string, reason: string) => {
    if (!rows.length) return pending(key, label, reason);
    const value = [...new Set(rows.map(pick))].join('; ');
    return ok(key, label, value, calculated(`${label} · L${line}`, value, 'cadeias da aba Cadenas', rows.map((x) => ({ name: typeName(x), value: String(x.value), source: src(label, String(x.value), x.source) }))));
  };
  out.push(listOf(strings, (x) => String(x.value).trim(), 'insulator', 'Tipo de isolador', 'tipo de isolador não consta em Cadenas'));
  out.push(listOf(strings.filter((x) => /suspens/i.test(typeName(x))), typeName, 'suspension_strings', 'Cadeias de suspensão', 'sem cadeia de suspensão em Cadenas'));
  out.push(listOf(strings.filter((x) => /ancora|anclaj|amarre/i.test(typeName(x))), typeName, 'dead_end_strings', 'Cadeias de ancoragem', 'sem cadeia de ancoragem em Cadenas'));

  const towers = tech('Torres');
  const guyed = get(towers, 'guyed'), self = get(towers, 'self_supporting');
  const kinds = [num(guyed?.value) ? 'Estaiada' : null, num(self?.value) ? 'Autoportante' : null].filter(Boolean) as string[];
  out.push(kinds.length ? ok('structures', 'Tipo de estrutura metálica', kinds.join(' e '), calculated(`Estruturas · L${line}`, kinds.join(' e '), 'tipos com torres na aba Torres', [
    ...(guyed ? [{ name: 'Estaiadas', value: fmtNumber(num(guyed.value) ?? 0, 0), source: src('Estaiadas', String(guyed.value), guyed.source) }] : []),
    ...(self ? [{ name: 'Autoportantes', value: fmtNumber(num(self.value) ?? 0, 0), source: src('Autoportantes', String(self.value), self.source) }] : []),
  ])) : pending('structures', 'Tipo de estrutura metálica', 'aba Torres sem torres'));
  return out;
}

/** Valores da tabela de preços da PC: por linha e total, com e sem REIDI. */
export function priceFields(d: AssemblyData): { lines: { number: number; fields: AssemblyField[] }[]; total: AssemblyField[] } {
  const cell = (set: PriceSet | null, reason: string | null, key: string, label: string, sale: number | null | undefined, ref: string | null | undefined) =>
    set && sale !== null && sale !== undefined
      ? ok(key, label, money(sale), { ...workbookSource(set.ref, label, money(sale), ref ?? ''), revision: `${set.ref.revision ?? ''} · ${set.how}`.trim() })
      : pending(key, label, reason ?? 'sem valor de venda');
  const { with: w, without: wo, reason } = d.prices;
  return {
    lines: d.workbook.lines.map((l) => ({
      number: l.number,
      fields: [
        ok('price_line_name', 'Escopo', `LT ${l.name}`, workbookSource(d.workbook.ref, `Linha ${l.number}`, l.name, l.source.name ?? 'Datos')),
        cell(w, reason.with, 'price_with_reidi', `Valor com REIDI · L${l.number}`, w?.lines.find((x) => x.number === l.number)?.sale, w?.lines.find((x) => x.number === l.number)?.source),
        cell(wo, reason.without, 'price_without_reidi', `Valor sem REIDI · L${l.number}`, wo?.lines.find((x) => x.number === l.number)?.sale, wo?.lines.find((x) => x.number === l.number)?.source),
      ],
    })),
    total: [
      cell(w, reason.with, 'total_with_reidi', 'Total com REIDI', w?.total.sale, w?.total.source),
      cell(wo, reason.without, 'total_without_reidi', 'Total sem REIDI', wo?.total.sale, wo?.total.source),
    ],
  };
}
