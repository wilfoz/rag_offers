// Campos da página do projeto, montados a partir da planilha vigente, do Controle de Ofertas, do inventário e dos
// campos preenchidos pelos documentos. Campo sem fonte fica pendente, com o motivo.
import { DOCUMENT_QUESTIONS, type SectionId } from './document-questions.js';
import { calculated, fmtDate, fmtNumber, workbookSource, type DocumentSource, type FieldSource, type WorkbookRef } from './field-source.js';

export type ScopeColumn = 'contractor' | 'client_supply' | 'excluded';

export interface PageField {
  key: string;
  section: SectionId;
  label: string;
  status: 'filled' | 'pending';
  value: string | null;
  reason: string | null;
  source: FieldSource | null;
  /** Coluna do escopo dos serviços. */
  column?: ScopeColumn;
}

export interface LineData { number: number; name: string; voltageKv: number | null; lengthKm: number | null; states: { state: string; share: number }[]; source: Record<string, string> }
export interface CellDatum { sheet: string; line: number | null; group: string; key: string; value: string | number | null; source: string | null }

export interface WorkbookData { ref: WorkbookRef; lines: LineData[]; indicators: CellDatum[]; technical: CellDatum[] }

export interface OfferRevision { client: string | null; project: string | null; deliveryDate: string | null; status: string | null; fileName: string; sheet: string; cell: string; importedAt: string | null }

export interface DocumentField {
  key: string; found: boolean; value: string | null; reason: string | null;
  documentId: string | null; documentName: string | null; fileId: string | null; path: string | null; memberPath: string | null;
  locator: string | null; quote: string | null; revision: string | null; deliveryDate: string | null;
}

export interface FieldRun { status: 'queued' | 'running' | 'completed' | 'failed'; createdAt: string; finishedAt: string | null; error: string | null }

export interface ProjectData {
  opportunity: { id: string; folder: string; code: string | null; client: string | null; project: string | null; category: string };
  workbook: WorkbookData | null;
  offer: OfferRevision | null;
  firstDelivery: { date: string; fileId: string; path: string } | null;
  run: FieldRun | null;
  documentFields: DocumentField[];
}

const NO_WORKBOOK = 'sem planilha de custo vigente extraída';
const filled = (f: Omit<PageField, 'status' | 'reason'>): PageField => ({ ...f, status: 'filled', reason: null });
const pending = (key: string, section: SectionId, label: string, reason: string, column?: ScopeColumn): PageField =>
  ({ key, section, label, status: 'pending', value: null, reason, source: null, ...(column ? { column } : {}) });

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const lineLabel = (l: { number: number }) => `L${l.number}`;

/* ---------- Informações gerais ---------- */

function general(d: ProjectData): PageField[] {
  const out: PageField[] = [];
  const o = d.opportunity;
  const folderSource = (title: string, value: string): DocumentSource =>
    ({ kind: 'document', title, value, file: { path: o.folder }, location: 'nome da pasta da oportunidade', excerpt: o.folder });
  const offerSource = (title: string, value: string): FieldSource => ({
    kind: 'workbook', title, value, file: { path: d.offer!.fileName }, sheet: d.offer!.sheet, cell: d.offer!.cell,
    revision: d.offer!.importedAt ? `Controle de Ofertas importado em ${fmtDate(d.offer!.importedAt)}` : 'Controle de Ofertas', extractedAt: d.offer!.importedAt,
  });
  for (const [key, label, fromOffer, fromFolder] of [
    ['client', 'Cliente', d.offer?.client, o.client], ['project', 'Empreendimento', d.offer?.project, o.project],
  ] as const) {
    if (fromOffer) out.push(filled({ key, section: 'general', label, value: fromOffer, source: offerSource(label, fromOffer) }));
    else if (fromFolder) out.push(filled({ key, section: 'general', label, value: fromFolder, source: folderSource(label, fromFolder) }));
    else out.push(pending(key, 'general', label, 'não consta no Controle de Ofertas nem no nome da pasta'));
  }

  const wb = d.workbook;
  if (!wb || !wb.lines.length) {
    for (const [key, label] of [['voltage', 'Tensão'], ['length', 'Extensão'], ['circuits', 'Circuitos'], ['states', 'Estados']]) {
      out.push(pending(key, 'general', label, wb ? 'planilha sem linhas na aba Datos' : NO_WORKBOOK));
    }
  } else {
    const lines = wb.lines;
    const voltages = lines.filter((l) => l.voltageKv !== null);
    if (voltages.length) {
      const distinct = [...new Set(voltages.map((l) => l.voltageKv))];
      const value = distinct.length === 1 ? `${fmtNumber(distinct[0]!)} kV` : voltages.map((l) => `${fmtNumber(l.voltageKv!)} kV (${lineLabel(l)})`).join(' · ');
      out.push(filled({ key: 'voltage', section: 'general', label: 'Tensão', value, source: calculated('Tensão', value, 'tensão de cada linha (Datos)',
        voltages.map((l) => ({ name: `${lineLabel(l)} · ${l.name}`, value: `${fmtNumber(l.voltageKv!)} kV`, source: workbookSource(wb.ref, `Tensão ${lineLabel(l)}`, `${fmtNumber(l.voltageKv!)} kV`, l.source.voltage_kv ?? 'Datos') }))) }));
    } else out.push(pending('voltage', 'general', 'Tensão', 'tensão não preenchida na aba Datos'));

    const withLength = lines.filter((l) => l.lengthKm !== null);
    if (withLength.length) {
      const total = withLength.reduce((s, l) => s + l.lengthKm!, 0);
      const value = withLength.length > 1
        ? `${fmtNumber(total, 1)} km (${withLength.map((l) => `${lineLabel(l)} ${fmtNumber(l.lengthKm!, 1)}`).join(' · ')})` : `${fmtNumber(total, 1)} km`;
      out.push(filled({ key: 'length', section: 'general', label: 'Extensão', value, source: calculated('Extensão', value, withLength.map(lineLabel).join(' + '),
        withLength.map((l) => ({ name: `${lineLabel(l)} · ${l.name}`, value: `${fmtNumber(l.lengthKm!, 2)} km`, source: workbookSource(wb.ref, `Extensão ${lineLabel(l)}`, `${fmtNumber(l.lengthKm!, 2)} km`, l.source.lengthKm ?? l.source.chosen_length_km ?? 'Datos') }))) }));
    } else out.push(pending('length', 'general', 'Extensão', 'extensão não preenchida em R{n} nem em Datos'));

    const circuits = wb.indicators.filter((i) => i.key === 'circuits' && num(i.value) !== null && i.source);
    if (circuits.length) {
      const distinct = [...new Set(circuits.map((c) => num(c.value)))];
      const value = distinct.length === 1 ? `${fmtNumber(distinct[0]!)}` : circuits.map((c) => `${fmtNumber(num(c.value)!)} (L${c.line})`).join(' · ');
      out.push(filled({ key: 'circuits', section: 'general', label: 'Circuitos', value, source: calculated('Circuitos', value, 'circuitos de cada linha (R{n})',
        circuits.map((c) => ({ name: `L${c.line}`, value: fmtNumber(num(c.value)!), source: workbookSource(wb.ref, `Circuitos L${c.line}`, fmtNumber(num(c.value)!), c.source!) }))) }));
    } else out.push(pending('circuits', 'general', 'Circuitos', 'nº de circuitos não consta em R{n}'));

    const terms: { name: string; value: string; source: FieldSource }[] = [];
    const states = new Set<string>();
    for (const l of lines) {
      l.states.forEach((s, i) => {
        if (s.share > 0 && s.state) {
          states.add(s.state);
          const ref = l.source[`state_${i + 1}`];
          if (ref) terms.push({ name: `${lineLabel(l)} · ${fmtNumber(s.share * 100, 0)} %`, value: s.state, source: workbookSource(wb.ref, `Estado ${lineLabel(l)}`, s.state, ref) });
        }
      });
    }
    if (states.size) {
      const value = [...states].join(', ');
      out.push(filled({ key: 'states', section: 'general', label: 'Estados', value, source: calculated('Estados', value, 'estados de cada linha com participação maior que zero (Datos)', terms) }));
    } else out.push(pending('states', 'general', 'Estados', 'estados não preenchidos na aba Datos'));
  }

  out.push(documentField(d, 'municipalities'));
  if (d.firstDelivery) {
    const value = fmtDate(d.firstDelivery.date);
    out.push(filled({ key: 'rfp_received', section: 'general', label: 'Recebimento do RFP', value, source: {
      kind: 'document', title: 'Recebimento do RFP', value, file: { id: d.firstDelivery.fileId, path: d.firstDelivery.path },
      location: 'data da primeira remessa dos documentos do cliente (nome da pasta)', delivery: `remessa ${value}`,
    } }));
  } else out.push(pending('rfp_received', 'general', 'Recebimento do RFP', 'nenhuma remessa datada nos documentos do cliente'));
  if (d.offer?.deliveryDate) {
    const value = fmtDate(d.offer.deliveryDate);
    out.push(filled({ key: 'proposal_delivery', section: 'general', label: 'Entrega da proposta', value, source: offerSource('Entrega da proposta', value) }));
  } else out.push(pending('proposal_delivery', 'general', 'Entrega da proposta', d.offer ? 'data de entrega vazia no Controle de Ofertas' : 'oportunidade sem registro no Controle de Ofertas'));
  out.push(documentField(d, 'price_base_date'));
  return out;
}

/* ---------- Engenharia (planilha vigente) ---------- */

/** Faixa de células de uma lista ("Suelos!D10" … "Suelos!D60" → "Suelos!D10:D60"). */
function range(refs: string[]): string {
  const parsed = refs.map((r) => { const i = r.lastIndexOf('!'); const m = /^([A-Z]+)(\d+)$/.exec(r.slice(i + 1)); return { sheet: r.slice(0, i), col: m?.[1] ?? '', row: Number(m?.[2] ?? 0) }; });
  const rows = parsed.map((p) => p.row).filter((n) => n > 0);
  const cols = [...new Set(parsed.map((p) => p.col))];
  if (!rows.length || cols.length !== 1) return refs[0];
  return `${parsed[0].sheet}!${cols[0]}${Math.min(...rows)}:${cols[0]}${Math.max(...rows)}`;
}

function engineering(d: ProjectData): PageField[] {
  const keys = [['structures', 'Estruturas'], ['tower_weight', 'Peso das torres'], ['foundations', 'Fundações'], ['conductor', 'Cabo condutor'],
    ['shield_wires', 'Para-raios e OPGW'], ['insulators', 'Isoladores'], ['crossings', 'Travessias']] as const;
  const wb = d.workbook;
  if (!wb) return [...keys.map(([k, l]) => pending(k, 'engineering', l, NO_WORKBOOK)), documentField(d, 'topography')];
  const t = (sheet: string) => wb.technical.filter((x) => x.sheet === sheet);
  const val = (rows: CellDatum[], line: number | null, key: string) => rows.find((x) => x.line === line && x.key === key);
  const lineNumbers = [...new Set(wb.lines.map((l) => l.number))];
  const out: PageField[] = [];
  const src = (title: string, value: string, ref: string | null) => workbookSource(wb.ref, title, value, ref ?? '');

  // Estruturas e peso: aba Torres.
  const towers = t('Torres');
  const tw = lineNumbers.map((n) => ({ n, total: val(towers, n, 'total'), guyed: val(towers, n, 'guyed'), self: val(towers, n, 'self_supporting'), weight: val(towers, n, 'total_weight_t') }));
  const withTowers = tw.filter((x) => num(x.total?.value) !== null);
  if (withTowers.length) {
    const sum = (k: 'total' | 'guyed' | 'self') => withTowers.reduce((s, x) => s + (num(x[k]?.value) ?? 0), 0);
    const value = `${fmtNumber(sum('total'), 0)} torres: ${fmtNumber(sum('guyed'), 0)} estaiadas e ${fmtNumber(sum('self'), 0)} autoportantes`;
    out.push(filled({ key: 'structures', section: 'engineering', label: 'Estruturas', value, source: calculated('Estruturas', value, 'soma das linhas (Torres)',
      withTowers.flatMap((x) => [
        { name: `L${x.n} · torres`, value: fmtNumber(num(x.total!.value)!, 0), source: src(`Torres L${x.n}`, fmtNumber(num(x.total!.value)!, 0), x.total!.source) },
        ...(x.guyed ? [{ name: `L${x.n} · estaiadas`, value: fmtNumber(num(x.guyed.value) ?? 0, 0), source: src(`Estaiadas L${x.n}`, fmtNumber(num(x.guyed.value) ?? 0, 0), x.guyed.source) }] : []),
        ...(x.self ? [{ name: `L${x.n} · autoportantes`, value: fmtNumber(num(x.self.value) ?? 0, 0), source: src(`Autoportantes L${x.n}`, fmtNumber(num(x.self.value) ?? 0, 0), x.self.source) }] : []),
      ])) }));
  } else out.push(pending('structures', 'engineering', 'Estruturas', 'aba Torres sem quantidade de torres'));
  const withWeight = tw.filter((x) => num(x.weight?.value) !== null);
  if (withWeight.length) {
    const total = withWeight.reduce((s, x) => s + num(x.weight!.value)!, 0);
    const value = `${fmtNumber(total, 0)} t`;
    out.push(filled({ key: 'tower_weight', section: 'engineering', label: 'Peso das torres', value, source: calculated('Peso das torres', value, 'soma das linhas (Torres)',
      withWeight.map((x) => ({ name: `L${x.n}`, value: `${fmtNumber(num(x.weight!.value)!, 1)} t`, source: src(`Peso L${x.n}`, `${fmtNumber(num(x.weight!.value)!, 1)} t`, x.weight!.source) }))) }));
  } else out.push(pending('tower_weight', 'engineering', 'Peso das torres', 'aba Torres sem peso total'));

  // Fundações: aba Suelos, torres por tipo de fundação.
  const soils = t('Suelos');
  const byFoundation = new Map<string, number>();
  const foundationRefs = new Map<number, string[]>();
  for (const f of soils.filter((x) => x.key.endsWith('|foundation') && typeof x.value === 'string')) {
    const prefix = f.key.split('|')[0];
    const towersCount = num(val(soils, f.line, `${prefix}|towers`)?.value) ?? 0;
    byFoundation.set(String(f.value), (byFoundation.get(String(f.value)) ?? 0) + towersCount);
    if (f.source && f.line !== null) foundationRefs.set(f.line, [...(foundationRefs.get(f.line) ?? []), f.source]);
  }
  if (byFoundation.size) {
    const ranked = [...byFoundation].sort((a, b) => b[1] - a[1]);
    const value = ranked.slice(0, 5).map(([k, v]) => `${k}: ${fmtNumber(v, 0)} torres`).join('; ') + (ranked.length > 5 ? `; mais ${ranked.length - 5} tipos` : '');
    out.push(filled({ key: 'foundations', section: 'engineering', label: 'Fundações', value, source: calculated('Fundações', value, 'torres por tipo de fundação (Suelos), soma das linhas',
      [...foundationRefs].map(([line, refs]) => ({ name: `L${line} · tipos de fundação`, value: `${refs.length} combinações`, source: src(`Fundações L${line}`, `${refs.length} combinações`, range(refs)) }))) }));
  } else out.push(pending('foundations', 'engineering', 'Fundações', 'aba Suelos sem tipos de fundação'));

  // Cabo condutor: aba Condutores (cabo principal e cabos por fase).
  const cond = t('Condutores');
  const conductors = lineNumbers.map((n) => ({ n, main: val(cond, n, 'main_conductor'), perPhase: val(cond, n, 'cables_per_phase') })).filter((x) => x.main?.value);
  if (conductors.length) {
    const label = (x: (typeof conductors)[number]) => `${String(x.main!.value)}${num(x.perPhase?.value) ? `, ${fmtNumber(num(x.perPhase!.value)!, 0)} por fase` : ''}`;
    const distinct = [...new Set(conductors.map(label))];
    const value = distinct.length === 1 ? distinct[0] : conductors.map((x) => `${label(x)} (L${x.n})`).join(' · ');
    out.push(filled({ key: 'conductor', section: 'engineering', label: 'Cabo condutor', value, source: calculated('Cabo condutor', value, 'cabo principal e cabos por fase de cada linha (Condutores)',
      conductors.flatMap((x) => [
        { name: `L${x.n} · cabo`, value: String(x.main!.value), source: src(`Cabo L${x.n}`, String(x.main!.value), x.main!.source) },
        ...(x.perPhase ? [{ name: `L${x.n} · por fase`, value: fmtNumber(num(x.perPhase.value) ?? 0, 0), source: src(`Cabos por fase L${x.n}`, fmtNumber(num(x.perPhase.value) ?? 0, 0), x.perPhase.source) }] : []),
      ])) }));
  } else out.push(pending('conductor', 'engineering', 'Cabo condutor', 'aba Condutores sem cabo principal'));

  // Para-raios e OPGW: aba CG, km por cabo (sem sobressalentes).
  const cg = t('CG').filter((x) => x.key.startsWith('km|') && (num(x.value) ?? 0) > 0);
  if (cg.length) {
    const byCable = new Map<string, number>();
    for (const x of cg) { const name = x.key.split('|').slice(2).join('|'); byCable.set(name, (byCable.get(name) ?? 0) + num(x.value)!); }
    const value = [...byCable].map(([k, v]) => `${k}: ${fmtNumber(v, 1)} km`).join('; ');
    out.push(filled({ key: 'shield_wires', section: 'engineering', label: 'Para-raios e OPGW', value, source: calculated('Para-raios e OPGW', value, 'km por cabo, soma das linhas (CG)',
      cg.map((x) => ({ name: `L${x.line} · ${x.key.split('|').slice(1).join(' · ')}`, value: `${fmtNumber(num(x.value)!, 1)} km`, source: src(`CG L${x.line}`, `${fmtNumber(num(x.value)!, 1)} km`, x.source) }))) }));
  } else out.push(pending('shield_wires', 'engineering', 'Para-raios e OPGW', 'aba CG sem cabos com extensão'));

  // Isoladores: aba Cadenas, tipo de isolador das cadeias do condutor.
  const ins = t('Cadenas').filter((x) => x.key.endsWith('|insulator_type') && typeof x.value === 'string' && x.value.trim());
  if (ins.length) {
    const seen = new Map<string, CellDatum>();
    for (const x of ins) if (!seen.has(String(x.value))) seen.set(String(x.value), x);
    const value = [...seen.keys()].join('; ');
    out.push(filled({ key: 'insulators', section: 'engineering', label: 'Isoladores', value, source: calculated('Isoladores', value, 'tipos de isolador das cadeias (Cadenas)',
      [...seen.values()].map((x) => ({ name: `L${x.line} · ${x.key.split('|')[1]}`, value: String(x.value), source: src(`Isolador L${x.line}`, String(x.value), x.source) }))) }));
  } else out.push(pending('insulators', 'engineering', 'Isoladores', 'tipo de isolador não encontrado na aba Cadenas'));

  // Travessias: aba Travessias, quantidade por tipo.
  const cross = t('Travessias').filter((x) => x.key.endsWith('|type') && typeof x.value === 'string' && x.value.trim());
  if (cross.length) {
    const byType = new Map<string, number>();
    const refs = new Map<number, string[]>();
    for (const x of cross) {
      byType.set(String(x.value), (byType.get(String(x.value)) ?? 0) + 1);
      if (x.source && x.line !== null) refs.set(x.line, [...(refs.get(x.line) ?? []), x.source]);
    }
    const value = `${fmtNumber(cross.length, 0)} travessias: ` + [...byType].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.toLowerCase()} ${fmtNumber(v, 0)}`).join(', ');
    out.push(filled({ key: 'crossings', section: 'engineering', label: 'Travessias', value, source: calculated('Travessias', value, 'travessias por tipo, soma das linhas (Travessias)',
      [...refs].map(([line, r]) => ({ name: `L${line}`, value: `${r.length} travessias`, source: src(`Travessias L${line}`, `${r.length} travessias`, range(r)) }))) }));
  } else out.push(pending('crossings', 'engineering', 'Travessias', 'aba Travessias sem travessias'));

  out.push(documentField(d, 'topography'));
  return out;
}

/* ---------- Escopo dos serviços (matriz de condições da Info&Cond) ---------- */

const GROUP_LABEL: Record<string, string> = { engineering: 'Engenharia', supply: 'Suprimentos', construction: 'Construção', environment: 'Meio ambiente', easements: 'Servidões' };

function scope(d: ProjectData): PageField[] {
  const wb = d.workbook;
  const out: PageField[] = [];
  const conditions = wb?.technical.filter((x) => x.sheet === 'Info&Cond' && x.group === 'conditions') ?? [];
  if (!wb) out.push(pending('scope_matrix', 'scope', 'Matriz de responsabilidades', NO_WORKBOOK));
  else if (!conditions.length) out.push(pending('scope_matrix', 'scope', 'Matriz de responsabilidades', 'matriz de condições da Info&Cond não extraída (extraia de novo a planilha vigente)'));
  else {
    const items = [...new Set(conditions.map((x) => x.key.split('|')[0]))];
    for (const item of items) {
      const get = (k: string) => conditions.find((x) => x.key === `${item}|${k}`);
      const group = String(get('group')?.value ?? '');
      if (!GROUP_LABEL[group]) continue;
      const name = String(get('name')?.value ?? item);
      const resp = get('responsible');
      const label = `${name} · ${GROUP_LABEL[group]}`;
      const who = typeof resp?.value === 'string' ? resp.value.trim().toUpperCase() : '';
      if (!resp || !who) { out.push(pending(`scope.${item}`, 'scope', label, 'responsável vazio na matriz da Info&Cond')); continue; }
      const column: ScopeColumn = who === 'CLIENTE' ? (group === 'supply' ? 'client_supply' : 'excluded') : 'contractor';
      const billing = get('direct_billing');
      const value = `${who === 'CLIENTE' ? 'Cliente' : who === 'ELECNOR' ? 'Contratada' : who}${billing?.value ? ` · faturamento direto: ${String(billing.value)}` : ''}`;
      const terms = [{ name: 'Responsável', value: who, source: workbookSource(wb.ref, `${name} · responsável`, who, resp.source ?? '') }];
      if (billing?.source) terms.push({ name: 'Cliente aceita faturamento direto', value: String(billing.value), source: workbookSource(wb.ref, `${name} · faturamento direto`, String(billing.value), billing.source) });
      out.push(filled({ key: `scope.${item}`, section: 'scope', label: name, value, column, source: calculated(label, value, 'matriz de condições da Info&Cond', terms) }));
    }
  }
  out.push({ ...documentField(d, 'exclusions'), column: 'excluded' });
  return out;
}

/* ---------- Campos dos documentos ---------- */

function documentField(d: ProjectData, key: string): PageField {
  const q = DOCUMENT_QUESTIONS.find((x) => x.key === key)!;
  const f = d.documentFields.find((x) => x.key === key);
  if (!f) {
    const reason = !d.run ? 'ainda não preenchido: use "Preencher pelos documentos"'
      : d.run.status === 'failed' ? `o preenchimento falhou: ${d.run.error ?? 'erro não informado'}`
        : d.run.status === 'completed' ? 'campo novo: preencha de novo pelos documentos' : 'preenchimento em andamento';
    return pending(key, q.section, q.label, reason);
  }
  if (!f.found || !f.value) return pending(key, q.section, q.label, f.reason ?? 'não encontrado nos documentos do cliente');
  const delivery = [f.deliveryDate ? `remessa ${fmtDate(f.deliveryDate)}` : null, f.revision ? `revisão ${f.revision}` : null].filter(Boolean).join(' · ') || null;
  return filled({ key, section: q.section, label: q.label, value: f.value, source: {
    kind: 'document', title: q.label, value: f.value, file: { ...(f.fileId ? { id: f.fileId } : {}), path: `${f.path ?? f.documentName ?? ''}${f.memberPath ? ` › ${f.memberPath}` : ''}` },
    location: f.locator ?? 'documento', delivery, excerpt: f.quote, extractedAt: d.run?.finishedAt ?? null,
  } });
}

function commercial(d: ProjectData): PageField[] {
  return DOCUMENT_QUESTIONS.filter((q) => q.section === 'commercial').map((q) => documentField(d, q.key));
}

export interface SectionSummary { id: SectionId; fields: number; pending: number }

/** Campos de todas as seções de campos, na ordem do protótipo, com a contagem por seção. */
export function buildPageFields(d: ProjectData): { fields: PageField[]; sections: SectionSummary[] } {
  const fields = [...general(d), ...engineering(d), ...scope(d), ...commercial(d)];
  const sections = (['general', 'engineering', 'scope', 'commercial'] as SectionId[]).map((id) => {
    const of = fields.filter((f) => f.section === id);
    return { id, fields: of.length, pending: of.filter((f) => f.status === 'pending').length };
  });
  return { fields, sections };
}
