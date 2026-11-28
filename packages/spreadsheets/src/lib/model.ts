// Regras de negócio puras: identificação das ofertas pelas pastas, séries/revisões das planilhas,
// data de entrega e montagem dos registros da base.
import type { Base, Histograma, Linha, Natureza, Oferta, ProducaoLT, SolosLT } from '../types';
import type { Extracted } from './extract';

export const LEILAO_RE = /^(\d{3})-(\d{4})$/;
export const OFERTA_RE = /^(\d{4})-(\d{3})/;
export const ESTUDO_RE = /estudos? de custo/i;
export const SKIP_DIR_RE = /refer[eê]ncia|orçamento ref|estudo de custo ref|^~|^\./i;
export const SUPERADO_RE = /superad|obsolet|stand-?by|antig/i;
export const CALC_EXT_RE = /\.(xlsm|xlsx|xls)$/i;
export const MIN_CALC_BYTES = 15e6;

const TIPOS = new Set(['LT', 'BESS', 'HV', 'UTE']);
export const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export interface UnitMeta {
  unitId: string; cod: string; origem: string; tipo: string; clienteHint: string | null;
  projeto?: string | null; lote?: string; folder: string;
}

/** Revisão a partir do nome do arquivo (R0, R12…). RX/ausente → -1 */
export function revOf(fileName: string): number {
  const base = fileName.replace(CALC_EXT_RE, '').replace(/\b\d{4}-\d{2,3}\b/g, ' ').replace(/LOTE-?\s?\d+/gi, ' ');
  let last = -1;
  for (const m of base.matchAll(/(?:^|[_\s.\-(])R(\d{1,2})(?=[_\s.\-)v]|$)/gi)) last = +m[1];
  return last;
}

/** Série = nome do arquivo sem revisão/versão/cenário (agrupa R0…Rn da mesma planilha) */
export function serieOf(fileName: string): string {
  let s = stripAccents(fileName.replace(CALC_EXT_RE, '')).toLowerCase().replace(/^copia de\s+/, '');
  s = s.replace(/\([^)]*\)/g, ' ');
  const base = s.replace(/\b\d{4}-\d{2,3}\b/g, (x) => x.replace('-', '§')).replace(/lote-?\s?\d+/g, (x) => x.replace(/[-\s]/g, '§'));
  const m = /(?:^|[_\s.\-])r(\d{1,2}|x)(?=[_\s.\-v]|$)/.exec(base);
  s = (m ? base.slice(0, m.index) : base).replace(/§/g, '-');
  return s.replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Identificação da oferta a partir dos nomes de pasta (do topo até a pasta da oferta) */
export function unitMeta(segments: string[]): UnitMeta {
  const name = segments[segments.length - 1];
  const leilaoIdx = segments.findIndex((s) => LEILAO_RE.test(s));
  if (leilaoIdx >= 0 && leilaoIdx < segments.length - 1) {
    const [, n, y] = LEILAO_RE.exec(segments[leilaoIdx])!;
    const par = /\(([^)]+)\)/.exec(name);
    return { unitId: `${segments[leilaoIdx]}/${name}`, cod: segments[leilaoIdx], origem: `Leilão ${n}/${y}`, tipo: 'LT',
      clienteHint: par ? par[1].trim().toUpperCase() : null, lote: name.replace(/\([^)]*\)/, '').trim(), folder: name };
  }
  const m = OFERTA_RE.exec(name);
  const segs = name.split(/\s?-\s/).map((s) => s.trim()).filter(Boolean);
  const rest = segs.slice(1);
  const tipos = rest.filter((s) => TIPOS.has(s.toUpperCase()));
  const outros = rest.filter((s) => !TIPOS.has(s.toUpperCase()));
  return { unitId: name, cod: m ? `${m[1]}-${m[2]}` : name, origem: 'Privado', tipo: tipos.join(' + ') || 'LT',
    clienteHint: (outros[0] || '').toUpperCase() || null, projeto: outros.slice(1).join(' - ') || null, folder: name };
}

const CLI_ALIAS: Record<string, string> = { 'AXIA ENERGIA': 'AXIA', 'TERRA NOVA': 'TERRANOVA' };
export const normCliente = (c: unknown): string => { const u = String(c ?? '').toUpperCase().trim(); return CLI_ALIAS[u] || u; };

/** Cliente de lote de leilão sem parênteses: "Calculo LT - CELEO-LOTE-004…" → CELEO */
export function clienteFromFile(fileName: string): string | null {
  const m = /calculo\s+lt\s*-\s*([^-]+?)\s*-\s*lote/i.exec(stripAccents(fileName));
  return m ? m[1].trim().toUpperCase() : null;
}

export interface Entrega { dt: string | null; dt0: string | null; dtsrc: string }
/** Data de entrega: pastas "5.x - dd.mm.aaaa Rn"; se a revisão da pasta for anterior à da planilha, usa a data da planilha */
export function entregaFrom(folderNames: string[] | undefined, rev: number, fileMtimeISO: string | null): Entrega {
  const ds: string[] = []; const revs: number[] = [];
  for (const n of folderNames ?? []) {
    const r = /R(\d+)\s*$/.exec(n.trim()); if (r) revs.push(+r[1]);
    const m = /(\d{1,2})[.\-](\d{1,2})[.\-](\d{2,4})/.exec(n); if (!m) continue;
    const d = +m[1], mo = +m[2]; let y = +m[3]; if (y < 100) y += 2000;
    if (y < 2025 || y > 2030 || mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    ds.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  ds.sort();
  const maxRev = revs.length ? Math.max(...revs) : -1;
  if (ds.length && maxRev >= rev) return { dt: ds[ds.length - 1], dt0: ds[0], dtsrc: 'pasta 5 - Proposta Entregue' };
  return { dt: fileMtimeISO, dt0: ds[0] ?? null, dtsrc: 'data da planilha de cálculo' };
}

const REGIAO_RE = /\b(sudeste|sul|nordeste|norte|centro oeste)\b/;
/** Escopo regional da série (SUL, SUDESTE, NORTE, NORDESTE, CENTRO OESTE), ou null */
export function escopoRegional(serie: string): string | null {
  const m = REGIAO_RE.exec(serie);
  return m ? m[1].toUpperCase() : null;
}

const COMMON = new Set(['calculo', 'lt', 'planilha', 'com', 'sem', 'reidi', 'xxx', 'br', 'energia', 'reduzida', 'de', 'do', 'da', 'e', 'he', 'v']);
/** Rótulo curto de escopo quando a mesma oferta tem mais de uma planilha (ex.: SUL / SUDESTE) */
export function escopoLabel(serie: string, unit: Pick<UnitMeta, 'clienteHint'>): string | null {
  const reg = escopoRegional(serie);
  if (reg) return reg;
  const cli = stripAccents(unit.clienteHint ?? '').toLowerCase().split(/\s+/);
  const words = serie.split(' ').filter((w) => !COMMON.has(w) && !cli.includes(w) && !/^\d+$/.test(w));
  const s = words.join(' ').trim();
  return s ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : null;
}

const NAT_RE = /RECAPAC|RECONDUT|SUBSTITU|ISOLADOR|INSTALA..O DE PR|TROCA|OPGW/;
const r0 = (v: unknown, n = 0): number | null => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(n) : null);
const pos = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? Math.round(v) : null);

export interface FileInfo { name: string; size: number; mtime: number | null }
export interface RecordInput { unit: UnitMeta; serie: string; file: FileInfo; escopo?: string | null; nrev?: number; entregaNames?: string[]; caminho?: string | null }

export interface Record3 { rec: Oferta; linhas: Linha[]; hist: Histograma | null; producao: ProducaoLT[]; solos: SolosLT[] }
/** Monta o registro da oferta + linhas de LT + histograma de recursos + cronograma e solos por LT a partir da extração */
export function buildRecord(x: Extracted, f: RecordInput): Record3 {
  const u = f.unit; const rt = x.rt;
  const gv = (k: string) => rt[k]?.custo_c_impostos ?? null;
  const venda = (x.bdi_venda as number) || (x.venda_total as number) || null;
  const custo = (x.bdi_custo_total as number) || null;
  let cliente: string, projeto: string;
  if (u.origem.startsWith('Leilão')) { cliente = normCliente(u.clienteHint || clienteFromFile(f.file.name) || x.cliente); projeto = `${cliente} ${u.lote}`; }
  else { cliente = normCliente(u.clienteHint || x.cliente); projeto = String(u.projeto || x.projeto || ''); }
  if (f.escopo) projeto += ` (${f.escopo})`;
  const rev = Math.max(revOf(f.file.name), 0);
  const mtimeISO = f.file.mtime ? new Date(f.file.mtime).toISOString().slice(0, 10) : null;
  const ent = entregaFrom(f.entregaNames, rev, mtimeISO);
  const tg: Oferta['tg'] = /BESS/.test(u.tipo) ? 'BESS' : u.tipo === 'LT' ? 'LT' : 'HV';
  const kvm = /(\d{2,3})\s*k\s*v/i.exec(x.descricao_lt ?? '');
  const ok = !!(venda && custo);
  const blob = [x.leilao, x.projeto, projeto, x.descricao_lt, f.file.name].join(' ').toUpperCase();
  const nat: Natureza = NAT_RE.test(stripAccents(blob)) ? 'Manutenção / reforço' : 'LT nova';
  const rec: Oferta = {
    key: `${u.unitId}|${f.serie}`, cod: u.cod, org: u.origem, tg, tipo: u.tipo, cli: cliente, proj: projeto, lt: (x.descricao_lt ?? '').trim(), kv: kvm ? +kvm[1] : null,
    rev, nrev: Math.max(f.nrev ?? 0, rev + 1), km: r0(x.km, 2), torres: (x.n_torres as number) ?? null, ton: r0(x.peso_torres_t, 1), meses: (x.meses_obra as number) ?? null, reidi: (x.reidi as string) ?? null,
    v: r0(venda), c: r0(custo), epc: r0(gv('TOTAL EPC')), sup: r0(gv('SUBTOTAL SUMINISTROS')), serv: r0(gv('SUBTOTAL SERVICIOS')),
    ind: r0((gv('DIRECCION DE OBRA') ?? 0) + (gv('PATIOS Y ALMACENES') ?? 0)),
    exe: r0((gv('OBRA CIVIL') ?? 0) + (gv('MONTAJE TORRES') ?? 0) + (gv('TENDIDO') ?? 0)),
    mg: venda && custo ? r0((venda - custo) / venda, 4) : null, bdi: r0(x.bdi_final_pct, 4), k: r0(x.fator_k, 3), cont: r0(x.pct_contingencias, 4), alvo: r0(x.pct_margen, 4),
    ok, st: ok ? 'OK' : 'Planilha com erro de cálculo (valores incompletos)', arq: f.file.name, caminho: f.caminho ?? null, nat,
    dt: ent.dt, dt0: ent.dt0, dtsrc: ent.dtsrc, mtime: mtimeISO, mtime_ts: f.file.mtime ?? null, atualizado: new Date().toISOString().slice(0, 10),
  };
  const linhas: Linha[] = x.linhas.map((l) => ({ key: rec.key, nome: l.nome.replace(/^L\.T\.\s*/, ''), kv: l.kv, km: r0(l.km, 2), tor: l.torres, nat,
    sup: pos(l.supressao_km), civ: pos(l.civil_torre), mon: pos(l.montagem_t), lan: pos(l.lanc_km) }));
  return { rec, linhas, hist: x.histograma ? { key: rec.key, ...x.histograma } : null,
    producao: (x.producao ?? []).map((p) => ({ key: rec.key, ...p })), solos: (x.solos ?? []).map((p) => ({ key: rec.key, ...p })) };
}

/** Item de mesclagem: registro da oferta com tudo o que pertence à sua chave */
export interface ItemBase { rec: Oferta; linhas: Linha[]; hist?: Histograma | null; producao?: ProducaoLT[]; solos?: SolosLT[] }
/** Junta registros novos na base: substitui registro, linhas, histograma, produção e solos pela mesma chave.
 *  O que a nova revisão não tiver (sem aba HT; `producao`/`solos` vazios) é removido daquela chave. `producao`/`solos`
 *  ausentes no item (base antiga, sem esses campos) mantêm os registros existentes. */
export function mergeBase(base: Base, items: ItemBase[]): Base {
  const ofertas = new Map(base.ofertas.map((o) => [o.key, o]));
  const hists = new Map((base.histogramas ?? []).map((h) => [h.key, h]));
  let linhas = base.linhas.slice(); let producao = (base.producao ?? []).slice(); let solos = (base.solos ?? []).slice();
  for (const { rec, linhas: ls, hist, producao: pr, solos: so } of items) {
    ofertas.set(rec.key, rec); linhas = linhas.filter((l) => l.key !== rec.key).concat(ls);
    if (hist) hists.set(rec.key, hist); else hists.delete(rec.key);
    if (pr) producao = producao.filter((p) => p.key !== rec.key).concat(pr);
    if (so) solos = solos.filter((p) => p.key !== rec.key).concat(so);
  }
  return { ...base, gerado_em: new Date().toISOString(), ofertas: [...ofertas.values()], linhas, histogramas: [...hists.values()], producao, solos };
}

/* ---- uma versão por oferta ---- */

/** Grupo de versões da oferta: pasta da oferta (unitId) + escopo regional da série, quando houver */
export function grupoDe(key: string): string {
  const i = key.lastIndexOf('|');
  const unitId = i >= 0 ? key.slice(0, i) : key; const serie = i >= 0 ? key.slice(i + 1) : '';
  return `${unitId}|${escopoRegional(serie) ?? ''}`;
}

type Versao = Pick<Oferta, 'key' | 'rev' | 'mtime' | 'atualizado'> & { mtime_ts?: number | null };
const tsDe = (o: Versao): number | null => (typeof o.mtime_ts === 'number' && Number.isFinite(o.mtime_ts) ? o.mtime_ts : null);
/**
 * Compara duas versões do mesmo grupo: > 0 se `a` é a mais nova. Ordem: data e hora da planilha (só o dia, se uma delas não
 * tiver hora), revisão, chave sendo importada agora (`preferidas`), data de importação. 0 = empate (fica a ordem da base).
 */
export function maisNova(a: Versao, b: Versao, preferidas?: ReadonlySet<string>): number {
  const ta = tsDe(a), tb = tsDe(b);
  if (ta != null && tb != null) { if (ta !== tb) return ta - tb; }
  else { const da = a.mtime ?? '', db = b.mtime ?? ''; if (da !== db) return da < db ? -1 : 1; }
  const ra = a.rev ?? -1, rb = b.rev ?? -1;
  if (ra !== rb) return ra - rb;
  const pa = !!preferidas?.has(a.key), pb = !!preferidas?.has(b.key);
  if (pa !== pb) return pa ? 1 : -1;
  const ua = a.atualizado ?? '', ub = b.atualizado ?? '';
  return ua === ub ? 0 : ua < ub ? -1 : 1;
}

/** Versão vigente de cada grupo, indexada pela chave do grupo */
export function vigentes<T extends Versao>(ofertas: readonly T[], preferidas?: ReadonlySet<string>): Map<string, T> {
  const m = new Map<string, T>();
  for (const o of ofertas) { const g = grupoDe(o.key); const atual = m.get(g); if (!atual || maisNova(o, atual, preferidas) > 0) m.set(g, o); }
  return m;
}

/** Mantém só a versão vigente de cada grupo, com as LTs, histogramas, produção e solos dela; `ocultas` = registros removidos */
export function deduplicar(base: Base, preferidas?: ReadonlySet<string>): { base: Base; ocultas: Oferta[] } {
  const vig = new Set<Oferta>(vigentes(base.ofertas, preferidas).values());
  if (vig.size === base.ofertas.length) return { base, ocultas: [] };
  const ofertas = base.ofertas.filter((o) => vig.has(o));
  const keys = new Set(ofertas.map((o) => o.key));
  const out: Base = { ...base, ofertas, linhas: base.linhas.filter((l) => keys.has(l.key)) };
  if (base.histogramas) out.histogramas = base.histogramas.filter((h) => keys.has(h.key));
  if (base.producao) out.producao = base.producao.filter((p) => keys.has(p.key));
  if (base.solos) out.solos = base.solos.filter((p) => keys.has(p.key));
  return { base: out, ocultas: base.ofertas.filter((o) => !vig.has(o)) };
}

/** Situação de um registro importado dentro do seu grupo em `ofertas` (base já mesclada com a importação):
 *  `vigente` = versão que fica (se não for `rec`, a importada é mais antiga e não entra) e `substitui` = outras versões removidas */
export function situacaoNoGrupo(rec: Oferta, ofertas: readonly Oferta[], preferidas?: ReadonlySet<string>): { vigente: Oferta; substitui: number } {
  const g = grupoDe(rec.key);
  const doGrupo = ofertas.filter((o) => o.key !== rec.key && grupoDe(o.key) === g).concat(rec);
  const vigente = vigentes(doGrupo, preferidas).get(g)!;
  return { vigente, substitui: vigente === rec ? doGrupo.length - 1 : 0 };
}

/** Acrescenta/atualiza só os histogramas, sem tocar em ofertas e linhas (preenchimento da base publicada) */
export function withHistogramas(base: Base, hists: Histograma[]): Base {
  return withComplementos(base, { hists });
}

/** Complementos relidos das planilhas pela ferramenta de linha de comando */
export interface Complementos { hists?: Histograma[]; producao?: Map<string, ProducaoLT[]>; solos?: Map<string, SolosLT[]> }
/** Acrescenta/atualiza histogramas, produção e solos sem tocar em ofertas e linhas. Em `producao`/`solos`, cada chave
 *  presente no mapa substitui todos os registros daquela oferta; chaves ausentes (planilha não lida) mantêm os anteriores. */
export function withComplementos(base: Base, c: Complementos): Base {
  const keys = new Set(base.ofertas.map((o) => o.key));
  const ordem = new Map(base.ofertas.map((o, i) => [o.key, i]));
  const out: Base = { ...base };
  if (c.hists) {
    const m = new Map((base.histogramas ?? []).map((h) => [h.key, h]));
    for (const h of c.hists) if (keys.has(h.key)) m.set(h.key, h);
    out.histogramas = base.ofertas.map((o) => m.get(o.key)).filter((h): h is Histograma => !!h);
  }
  const porLT = <T extends { key: string; lt: number }>(antes: T[] | undefined, novos: Map<string, T[]>): T[] => {
    const lista = (antes ?? []).filter((x) => keys.has(x.key) && !novos.has(x.key));
    for (const [k, xs] of novos) if (keys.has(k)) lista.push(...xs);
    return lista.sort((a, b) => ordem.get(a.key)! - ordem.get(b.key)! || a.lt - b.lt);
  };
  if (c.producao) out.producao = porLT(base.producao, c.producao);
  if (c.solos) out.solos = porLT(base.solos, c.solos);
  return out;
}
