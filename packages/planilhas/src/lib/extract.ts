// Extração dos indicadores de uma planilha de cálculo de LT (template "Calculo LT" da Elecnor).
import { openWorkbook, readSheets, type CellValue, type SheetMap, type SheetSpec } from './xlsxlite';
import type { Atividade, AtividadeCR, CurvaFin, Histograma, Macro, ProducaoLT, SoloItem, SolosLT } from '../types';

export const SHEETS = {
  'Info&Cond': { maxRow: 60, maxCol: 40 },
  RT: { maxRow: 90, maxCol: 26 },
  BDI: { maxRow: 45, maxCol: 8 },
  Resumen: { maxRow: 100, maxCol: 8 },
  'Ratios coste': { maxRow: 115, maxCol: 40 },
  HT: { maxRow: 650, maxCol: 64, optional: true }, // histogramas mensais (meses M1…M60 em D…BK)
  Datos: { maxRow: 30, maxCol: 16, optional: true }, // LTs: tensão, nome, extensão, UFs
  Suelos: { maxRow: 900, maxCol: 8, optional: true }, // blocos por LT: solo × fundação × estrutura × torres
} as const satisfies Record<string, SheetSpec>;
/** Cronograma financeiro das abas CRn: colunas AR (44) … CY (103) = unidades 1…60 (M1…M60 ou S1…S60), datas na linha 3 */
export const CR_COL0 = 44, CR_NCOL = 60;
/** Cronograma de serviços (CR1…CR10), lido numa segunda etapa só para as LTs existentes */
export const CR_SPEC: SheetSpec = { maxRow: 2500, maxCol: CR_COL0 + CR_NCOL - 1, optional: true };
/** Cronograma e solos extraídos (a chave da oferta entra em buildRecord) */
export type ProducaoX = Omit<ProducaoLT, 'key'>;
export type SolosX = Omit<SolosLT, 'key'>;

export interface RTRow { custo_neto: number | null; custo_c_impostos: number | null; fat_direta: number | null; custo_elecnor: number | null; venda: number | null }
export interface LinhaRatios { linha: number; nome: string; kv: number | null; km: number; torres: number | null; supressao_km: number | null; acessos_km: number | null; civil_torre: number | null; montagem_t: number | null; lanc_km: number | null }
export interface Extracted {
  abas: number;
  [k: string]: unknown;
  rt: Record<string, RTRow>;
  linhas: LinhaRatios[];
  descricao_lt: string | null;
  histograma: HistogramaX | null;
  /** Cronograma de serviços por LT (abas CRn) */
  producao: ProducaoX[];
  /** Solos e UFs por LT (abas Suelos e Datos) */
  solos: SolosX[];
  /** Avisos de leitura das abas de cronograma e solos (blocos/abas não reconhecidos) */
  avisos: string[];
}
/** Histograma extraído (a chave da oferta entra em buildRecord) */
export type HistogramaX = Omit<Histograma, 'key'>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const rd = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const num = (v: unknown): number | null => (isNum(v) ? v : null);
const serialToISO = (v: CellValue | null): CellValue | null => {
  if (!isNum(v) || v < 20000 || v > 80000) return v;
  return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
};

interface Cell { r: number; c: number; v: CellValue }
function grid(map: SheetMap) {
  const cells: Cell[] = [...map.entries()].map(([k, v]) => { const [r, c] = k.split(',').map(Number); return { r, c, v }; }).sort((a, b) => a.r - b.r || a.c - b.c);
  const get = (r: number, c: number) => map.get(`${r},${c}`);
  const find = (label: string, col: number | null = null): Cell | null => {
    const L = label.toUpperCase();
    for (const x of cells) if (typeof x.v === 'string' && x.v.trim().toUpperCase().startsWith(L) && (col == null || x.c === col)) return x;
    return null;
  };
  return { cells, get, find };
}

export function extractWorkbook(buf: ArrayBuffer | Uint8Array): Extracted {
  const wb = openWorkbook(buf);
  const sheets = wb.read(SHEETS); const sheetNames = wb.sheetNames;
  const missing = Object.entries(SHEETS).filter(([s, spec]) => !('optional' in spec && spec.optional) && !sheets[s]).map(([s]) => s);
  if (missing.length) throw new Error('Não parece uma planilha de cálculo de LT (faltam abas: ' + missing.join(', ') + ')');
  const out: Extracted = { abas: sheetNames.length, rt: {}, linhas: [], descricao_lt: null, histograma: sheets.HT ? extractHistograma(sheets.HT) : null, producao: [], solos: [], avisos: [] };

  // Info&Cond
  let g = grid(sheets['Info&Cond']);
  const info: [string, string][] = [['NOMBRE DEL LEILÃO', 'leilao'], ['NOMBRE DEL PROYECTO', 'projeto'], ['CLIENTE', 'cliente'], ['FECHA OFERTA', 'data_oferta'],
    ['FECHA DEL LEILÃO', 'data_leilao'], ['FECHA PREVISTA INICIO', 'data_inicio'], ['FECHA INICIO EN OPERACI', 'data_operacao'],
    ['VALOR ESTIMADO ANEEL', 'capex_aneel'], ['RECETA MÁXIMA ANUAL PERMITIDA', 'rap_max'], ['ULTIMA REVISON', 'ultima_rev'], ['USUARIO ÚLTIMA', 'usuario']];
  for (const [lab, key] of info) {
    const p = g.find(lab); if (!p) continue;
    const vals: CellValue[] = []; for (let c = p.c + 1; c < p.c + 20; c++) { const v = g.get(p.r, c); if (v != null) vals.push(v); }
    out[key] = key.startsWith('data_') ? serialToISO(vals[0] ?? null) : (vals[0] ?? null);
    if (key === 'data_operacao' && vals.length > 1) out.prazo_meses = num(vals[1]);
  }

  // RT
  g = grid(sheets.RT);
  const cols = { custo_neto: 4, custo_c_impostos: 12, fat_direta: 14, custo_elecnor: 15, venda: 19 } as const;
  for (const x of g.cells) {
    if (x.c === 3 && typeof x.v === 'string' && x.r < 45) {
      const row = {} as RTRow; let any = false;
      for (const [k, c] of Object.entries(cols)) { const v = num(g.get(x.r, c)); row[k as keyof RTRow] = v; if (v != null) any = true; }
      if (any) out.rt[x.v.trim()] = row;
    }
  }
  const labRight = (lbl: string, col: number, off = 1): number | null => { const p = g.find(lbl, col); if (!p) return null; for (let c = p.c + off; c < p.c + 6; c++) { const v = g.get(p.r, c); if (isNum(v)) return v; } return null; };
  out.km = labRight('Longitud de la L', 3);
  for (const [l, k] of [['Garantías', 'pct_garantias'], ['S/ Producción', 'pct_sprod'], ['Riesgo País', 'pct_riesgo_pais'], ['Financieros', 'pct_financieros'],
    ['Contingencias', 'pct_contingencias'], ['Estructuras', 'pct_estructuras'], ['Margen España', 'pct_margen'], ['Impuestos', 'pct_impuestos'], ['TOTAL', 'pct_total_sobre_venta'], ['K =', 'fator_k']] as const) out[k] = labRight(l, 17);
  out.beneficio_neto = labRight('Beneficio Neto', 19);
  out.venda_total = labRight('TOTAL Contrato', 19);
  { const p = g.find('Beneficio REIDI'); out.reidi = p ? g.get(p.r, 15) ?? null : null; }

  // BDI
  g = grid(sheets.BDI);
  for (const [l, k] of [['Venta contrato', 'bdi_venda'], ['Coste Total Brasil', 'bdi_custo_brasil'], ['Margen y beneficio bruto', 'bdi_margem_bruta'],
    ['Margen y beneficio antes', 'bdi_bai_brasil'], ['Margen y beneficio después', 'bdi_lucro_liq_brasil'], ['Coste TOTAL PROYECTO', 'bdi_custo_total'],
    ['Beneficio antes de impuestos (BAI)', 'bdi_bai'], ['BDI Final', 'bdi_final']] as const) {
    const p = g.find(l, 2); if (p) { out[k] = num(g.get(p.r, 6)); out[k + '_pct'] = num(g.get(p.r, 5)); }
  }

  // Resumen
  g = grid(sheets.Resumen);
  for (const [l, k, c] of [['Meses LI', 'meses_li', 4], ['Meses Obra', 'meses_obra', 4], ['Meses Contrato', 'meses_contrato', 4], ['Numero de torres', 'n_torres', 5], ['% Atirantadas', 'pct_estaiadas', 5], ['Peso total', 'peso_torres_t', 5]] as const) {
    const p = g.find(l, 3); if (p) out[k] = num(g.get(p.r, c));
  }
  { const pt = g.cells.filter((x) => x.v === 'Peso total'); if (pt.length > 1) out.peso_condutor_t = num(g.get(pt[1].r, 5)); }
  { const p = g.find('L.T.'); out.descricao_lt = p ? String(p.v).trim() : null; }

  // Ratios coste: um bloco de 4 colunas por LT
  g = grid(sheets['Ratios coste']);
  const rowOf = new Map<string, number>();
  for (const x of g.cells) if (x.c === 1 && typeof x.v === 'string') { const k = x.v.trim().toUpperCase(); if (!rowOf.has(k)) rowOf.set(k, x.r); }
  const R = (lbl: string) => { for (const [k, r] of rowOf) if (k.startsWith(lbl)) return r; return null; };
  const rows = { civil: R('OBRAS CIVILES'), acessos: R('ACCESOS'), supressao: R('LIMPIEZA DE FRANJA'), mont: R('MONTAJE TORRES'), lanc: R('LANZAMIENTO DE CABLES') };
  for (let k = 0; k < 8; k++) {
    const c0 = 2 + 4 * k; const name = g.get(4, c0); const km = num(g.get(8, c0)); const tor = num(g.get(8, c0 + 1));
    if (!name || !km) continue;
    const m = /(\d{2,3})\s*k\s*v/i.exec(String(name));
    const get = (key: keyof typeof rows, off: number) => { const r = rows[key]; return r ? num(g.get(r, c0 + off)) : null; };
    out.linhas.push({ linha: k + 1, nome: String(name).trim(), kv: m ? +m[1] : null, km, torres: tor,
      supressao_km: get('supressao', 0), acessos_km: get('acessos', 0), civil_torre: get('civil', 1), montagem_t: get('mont', 2), lanc_km: get('lanc', 0) });
  }

  // Cronograma de serviços e solos por LT (abas opcionais; segunda etapa de leitura só para as CRn das LTs existentes)
  Object.assign(out, extractExecucao(sheets, wb.read, out.linhas));
  return out;
}

/** Produção (CRn) e solos (Suelos + Datos) por LT. Os nºs de LT vêm de `Datos`; sem ela, das linhas de `Ratios coste`. */
export function extractExecucao(sheets: Record<string, SheetMap>, ler: (spec: Record<string, SheetSpec>) => Record<string, SheetMap>,
  linhas: { linha: number; nome: string; kv: number | null; km: number }[] = []): { producao: ProducaoX[]; solos: SolosX[]; avisos: string[] } {
  const datos = sheets.Datos ? extractDatos(sheets.Datos) : [];
  const porLT = new Map(datos.map((d) => [d.lt, d]));
  const nums = datos.length ? datos.map((d) => d.lt) : linhas.map((l) => l.linha);
  const avisos: string[] = [];
  const crs = nums.length ? ler(Object.fromEntries(nums.map((n) => [`CR${n}`, CR_SPEC]))) : {};
  const producao: ProducaoX[] = [];
  for (const n of nums) {
    const m = crs[`CR${n}`]; if (!m) continue;
    const cr = extractCronograma(m);
    if (!cr) { avisos.push(`CR${n}: nenhuma atividade reconhecida`); continue; }
    if (!cr.ativ.some((a) => a.ini != null) && !cr.fin) { avisos.push(`CR${n}: nenhuma equipe com período nem avanço financeiro`); continue; }
    const d = porLT.get(n); const l = linhas.find((x) => x.linha === n);
    const nome = (d?.nome || cr.nome || l?.nome || `LT ${n}`).replace(/^L\.T\.\s*/i, '').trim();
    const kvNome = /(\d{2,3})\s*k\s*v/i.exec(cr.nome ?? '');
    const kv = d?.kv ?? l?.kv ?? (kvNome ? +kvNome[1] : null);
    producao.push({ lt: n, nome, kv, km: cr.km ?? d?.km ?? l?.km ?? null, torres: cr.torres, ton: cr.ton, escala: cr.escala, diasUnid: cr.diasUnid, ativ: cr.ativ,
      ...(cr.fin ? { fin: cr.fin, d0: cr.d0 } : {}) });
  }
  const solos: SolosX[] = [];
  if (sheets.Suelos) {
    for (const b of extractSuelos(sheets.Suelos)) {
      if (datos.length && !porLT.has(b.lt)) { avisos.push(`Suelos: bloco da LT ${b.lt} sem LT correspondente em Datos`); continue; }
      solos.push({ lt: b.lt, ufs: porLT.get(b.lt)?.ufs ?? [], itens: b.itens });
    }
  }
  return { producao, solos, avisos };
}

/** Lê só o que complementa uma base existente: aba HT, cronograma (CRn) e solos (Suelos/Datos; `Ratios coste` só para
 *  os nºs de LT quando falta Datos). Ofertas e linhas não são extraídas. */
export function extractComplementosArquivo(buf: ArrayBuffer | Uint8Array): { histograma: HistogramaX | null; producao: ProducaoX[]; solos: SolosX[]; avisos: string[] } {
  const wb = openWorkbook(buf);
  const sheets = wb.read({ HT: SHEETS.HT, Datos: SHEETS.Datos, Suelos: SHEETS.Suelos });
  let linhas: { linha: number; nome: string; kv: number | null; km: number }[] = [];
  if (!sheets.Datos) {
    const rc = wb.read({ 'Ratios coste': SHEETS['Ratios coste'] })['Ratios coste'];
    if (rc) { const g = grid(rc); for (let k = 0; k < 8; k++) { const c0 = 2 + 4 * k; const nm = g.get(4, c0); const km = num(g.get(8, c0)); if (nm && km) linhas.push({ linha: k + 1, nome: String(nm), kv: null, km }); } }
  }
  return { histograma: sheets.HT ? extractHistograma(sheets.HT) : null, ...extractExecucao(sheets, wb.read, linhas) };
}

/* ---------- Aba HT: histogramas mensais ---------- */
const ATIVIDADES: [string, Atividade][] = [['INDIRECTO', 'ind'], ['PRELIMINAR', 'pre'], ['OBRAS CIVIL', 'civ'], ['MONTAJE', 'mon'], ['TENDIDO', 'lan'], ['COMISIONAMIENTO', 'com']];
export const ATIV_KEYS: Atividade[] = ATIVIDADES.map(([, k]) => k);
const ymAdd = (ym: string, n: number): string => { const t = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const r1 = (v: unknown): number => (isNum(v) && v > 0 ? Math.round(v * 10) / 10 : 0);

/** Mão de obra por atividade e equipamentos por tipo, mês a mês. Colunas de mês: D… enquanto a linha 4 tiver data
 *  (mês da 1ª coluna + índice). Seções localizadas pelo título "HISTOGRAMA …" na coluna B; meses vazios nas pontas
 *  são cortados. Sem valores → null. */
export function extractHistograma(map: SheetMap): HistogramaX | null {
  const g = grid(map);
  let n = 0; while (n < 61) { const v = g.get(4, 4 + n); if (!isNum(v) || v < 20000 || v > 80000) break; n++; }
  if (!n) return null;
  const ini0 = String(serialToISO(g.get(4, 4) ?? null)).slice(0, 7);
  const heads = g.cells.filter((x) => x.c === 2 && typeof x.v === 'string' && x.v.trim().toUpperCase().startsWith('HISTOGRAMA')).map((x) => ({ r: x.r, t: String(x.v).trim().toUpperCase() }));
  const rowsOf = (prefix: string): number[] => {
    const i = heads.findIndex((h) => h.t.startsWith(prefix)); if (i < 0) return [];
    const end = heads[i + 1]?.r ?? Infinity; const out: number[] = [];
    for (let r = heads[i].r + 1; r < end && r <= 650; r++) if (g.get(r, 1) != null || g.get(r, 3) != null) out.push(r);
    return out;
  };
  const serie = (r: number) => Array.from({ length: n }, (_, i) => r1(g.get(r, 4 + i)));
  const mo = Object.fromEntries(ATIV_KEYS.map((k) => [k, new Array<number>(n).fill(0)])) as Record<Atividade, number[]>;
  for (const r of rowsOf('HISTOGRAMA MANO DE OBRA POR ACTIVIDAD')) {
    const lab = String(g.get(r, 3) ?? '').trim().toUpperCase(); const a = ATIVIDADES.find(([p]) => lab.startsWith(p))?.[1];
    if (a) serie(r).forEach((v, i) => (mo[a][i] += v));
  }
  const eq: Record<string, number[]> = {};
  for (const r of rowsOf('HISTOGRAMA EQUIPOS POR TIPO')) {
    const s = serie(r); if (!s.some((v) => v > 0)) continue;
    const nome = String(g.get(r, 3) ?? '').replace(/\s+/g, ' ').trim() || `Equipamento cód. ${g.get(r, 2) ?? r}`;
    eq[nome] = eq[nome] ? eq[nome].map((v, i) => Math.round((v + s[i]) * 10) / 10) : s;
  }
  const tot = (i: number) => ATIV_KEYS.reduce((t, k) => t + mo[k][i], 0) + Object.values(eq).reduce((t, s) => t + s[i], 0);
  let a = 0; while (a < n && !tot(a)) a++;
  if (a === n) return null;
  let b = n - 1; while (!tot(b)) b--;
  const cut = (s: number[]) => s.slice(a, b + 1);
  return { ini: ymAdd(ini0, a), mo: Object.fromEntries(ATIV_KEYS.map((k) => [k, cut(mo[k])])) as Record<Atividade, number[]>, eq: Object.fromEntries(Object.entries(eq).map(([k, s]) => [k, cut(s)])) };
}

/* ---------- Aba Datos: LTs da oferta (tensão, nome, extensão, UFs) ---------- */
export interface DatosLT { lt: number; kv: number | null; nome: string; km: number | null; ufs: { uf: string; f: number | null }[] }
const UF_RE = /^[A-Z]{2}$/;
/** Linhas abaixo do cabeçalho "ID | TENSION | INSTALACIÓN …": B = nº, C = kV, D = nome, G/H/I = extensão (I = escolhida),
 *  J/K = Estado 1 e fração, M/N = Estado 2 e fração. Para em "Longitud Total". */
export function extractDatos(map: SheetMap): DatosLT[] {
  const g = grid(map);
  const h = g.cells.find((x) => x.c === 2 && typeof x.v === 'string' && x.v.trim().toUpperCase() === 'ID');
  const out: DatosLT[] = [];
  for (let r = (h?.r ?? 4) + 1; r < (h?.r ?? 4) + 20; r++) {
    const id = g.get(r, 2);
    if (typeof id === 'string' && /longitud/i.test(id)) break;
    if (!isNum(id)) continue;
    const nome = String(g.get(r, 4) ?? '').trim(); const km = num(g.get(r, 9)) ?? num(g.get(r, 8)) ?? num(g.get(r, 7));
    if (!nome && !km) continue;
    const ufs: DatosLT['ufs'] = [];
    for (const [cu, cf] of [[10, 11], [13, 14]]) { const u = String(g.get(r, cu) ?? '').trim().toUpperCase(); if (UF_RE.test(u)) ufs.push({ uf: u, f: num(g.get(r, cf)) }); }
    out.push({ lt: id, kv: num(g.get(r, 3)), nome, km, ufs });
  }
  return out;
}

/* ---------- Aba Suelos: torres por solo, tipo de fundação e estrutura, por LT ---------- */
/** Blocos ancorados em "Numero total de torres"; o nº da LT está na coluna C logo acima (senão, a ordem do bloco).
 *  Linhas do cabeçalho "Suelo | Tipo fundación | Tipo estructura | % | Qty" até a linha de total (C vazio, F = 1). */
export function extractSuelos(map: SheetMap): { lt: number; itens: SoloItem[] }[] {
  const g = grid(map);
  const ancoras = g.cells.filter((x) => x.c === 4 && typeof x.v === 'string' && /^numero total de torres/i.test(x.v.trim())).map((x) => x.r);
  const out: { lt: number; itens: SoloItem[] }[] = [];
  ancoras.forEach((r0, k) => {
    const fim = ancoras[k + 1] ?? r0 + 400;
    let lt = k + 1; for (let r = r0 - 1; r >= r0 - 4; r--) { const v = g.get(r, 3); if (isNum(v)) { lt = v; break; } }
    let cab = -1; for (let r = r0; r < Math.min(fim, r0 + 10); r++) if (String(g.get(r, 3) ?? '').trim().toUpperCase() === 'SUELO') { cab = r; break; }
    if (cab < 0) return;
    const itens: SoloItem[] = [];
    for (let r = cab + 1; r < fim; r++) {
      const solo = String(g.get(r, 3) ?? '').trim();
      if (!solo) { if (g.get(r, 6) === 1) break; continue; }
      const torres = num(g.get(r, 7));
      if (torres && torres > 0) itens.push({ solo: solo.toUpperCase(), fund: String(g.get(r, 4) ?? '').replace(/\s+/g, ' ').trim(), estr: String(g.get(r, 5) ?? '').trim(), torres });
    }
    if (itens.length) out.push({ lt, itens });
  });
  return out;
}

/* ---------- Abas CRn: cronograma de serviços de uma LT ---------- */
export type CronogramaX = Omit<ProducaoLT, 'key' | 'lt' | 'nome' | 'kv'> & { nome: string | null };
const temLetra = /\p{L}/u;
/** Escala (L2 "Semana"/"Mes" ao lado de "Escala :", dias por unidade em M2), extensão, torres e peso de torres, e as
 *  atividades: linha com nome (C), unidade (G), quantidade (J) e custo unitário "BRL/…" (N). Cada linha de equipe
 *  (A = nº do equipamento) tem na linha seguinte o início (F), o fim (G) e a duração (L); sem duração = equipe não alocada. */
export function extractCronograma(map: SheetMap): CronogramaX | null {
  const g = grid(map);
  const esc = g.find('Escala');
  const escTxt = esc ? String(g.get(esc.r, esc.c + 1) ?? '').trim().toLowerCase() : '';
  const escala: 'semana' | 'mes' = escTxt.startsWith('sem') ? 'semana' : 'mes';
  const diasUnid = (esc && num(g.get(esc.r, esc.c + 2))) || (escala === 'semana' ? 5.5 : 22);
  const valC = (lbl: string) => { const p = g.find(lbl, 3); return p ? num(g.get(p.r, 6)) : null; };
  const pesos = g.cells.filter((x) => x.c === 3 && typeof x.v === 'string' && /^torres (atirantadas|autoportantes?)$/i.test(x.v.trim()) && String(g.get(x.r, 7) ?? '').trim().toLowerCase() === 'ton');
  const ton = pesos.length ? pesos.reduce((s, x) => s + (num(g.get(x.r, 6)) ?? 0), 0) : null;
  const nomeLT = g.cells.find((x) => x.r === 4 && x.c === 3 && typeof x.v === 'string')?.v as string | undefined;

  const ativ: AtividadeCR[] = []; const fin: Partial<Record<Macro, CurvaFin>> = {};
  let sec = '', grp = '', sub = ''; let atual: AtividadeCR | null = null;
  const maxR = g.cells.length ? g.cells[g.cells.length - 1].r : 0;
  for (let r = 7; r <= maxR; r++) {
    const A = g.get(r, 1), B = g.get(r, 2), C = g.get(r, 3), G = g.get(r, 7), J = g.get(r, 10), N = g.get(r, 14);
    if (typeof B === 'string' && temLetra.test(B) && !/^insertar/i.test(B.trim())) {
      sec = B.trim().toUpperCase(); grp = ''; sub = ''; atual = null;
      const mk = MACROS.find(([re]) => re.test(sec))?.[1];
      if (mk && !fin[mk]) { const cv = curvaFin(g.get, r); if (cv) fin[mk] = cv; }
      continue;
    }
    if (typeof C !== 'string' || !temLetra.test(C)) continue;
    const c = C.replace(/\s+/g, ' ').trim();
    const vazia = A == null && G == null && J == null && g.get(r, 6) == null && N == null;
    if (vazia && /^\p{L}/u.test(c)) {
      if (c === c.toUpperCase()) { grp = c; sub = ''; } else sub = c;
      atual = null; continue;
    }
    if (isNum(A)) {   // equipe da atividade atual
      if (!atual) continue;
      const ini = num(g.get(r + 1, 6)), fim = num(g.get(r + 1, 7)), dur = num(g.get(r + 1, 12));
      if (ini == null || fim == null || !dur || dur <= 0 || fim < ini) continue;
      atual.eq++; atual.ini = atual.ini == null ? ini : Math.min(atual.ini, ini); atual.fim = atual.fim == null ? fim : Math.max(atual.fim, fim);
      continue;
    }
    if (A == null && /^\p{L}/u.test(c) && typeof N === 'string' && /^BRL\//i.test(N.trim()) && isNum(J) && J > 0 && typeof G === 'string') {
      atual = { sec, grp, sub, nome: c, ud: G.trim(), qtd: rd(J, 3), eq: 0, ini: null, fim: null };
      ativ.push(atual);
    }
  }
  if (!ativ.length) return null;
  const temFin = Object.keys(fin).length > 0; const d0 = serialToISO(g.get(3, CR_COL0) ?? null);
  return { nome: nomeLT ? nomeLT.trim() : null, km: ((k) => (k == null ? null : rd(k, 3)))(valC('Longitud de l')), torres: valC('Torres totales'), ton: ton == null ? null : rd(ton, 3), escala, diasUnid, ativ,
    ...(temFin ? { fin, d0: typeof d0 === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d0) ? d0 : null } : {}) };
}

/** Macroatividades (título da seção na coluna B) cujo avanço financeiro mede o avanço físico */
const MACROS: [RegExp, Macro][] = [[/^PRELIMINAR/, 'pre'], [/^OBRAS CIVIL/, 'civ'], [/^MONTAJE/, 'mon'], [/^TENDIDO/, 'lan'], [/^COMISIONAMIENTO/, 'com']];
/** Valores da linha `r` nas colunas AR…CY (mil R$; negativos e vazios = 0), cortados ao 1º e ao último mês com valor.
 *  Sem valor positivo → null. */
function curvaFin(get: (r: number, c: number) => CellValue | undefined, r: number): CurvaFin | null {
  const v = Array.from({ length: CR_NCOL }, (_, i) => { const x = get(r, CR_COL0 + i); return isNum(x) && x > 0 ? rd(x, 3) : 0; });
  const a = v.findIndex((x) => x > 0); if (a < 0) return null;
  let b = v.length - 1; while (!v[b]) b--;
  return { i0: a + 1, v: v.slice(a, b + 1) };
}

/** Lê só a aba HT de uma planilha (para acrescentar histogramas a uma base existente) */
export function extractHistogramaArquivo(buf: ArrayBuffer | Uint8Array): HistogramaX | null {
  const { sheets } = readSheets(buf, { HT: SHEETS.HT });
  return sheets.HT ? extractHistograma(sheets.HT) : null;
}
