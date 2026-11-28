// Varredura das pastas escolhidas (File System Access API ou <input webkitdirectory>).
import { ESTUDO_RE, SKIP_DIR_RE, SUPERADO_RE, CALC_EXT_RE, MIN_CALC_BYTES, unitMeta, serieOf, revOf, escopoLabel, type UnitMeta } from './model';

const SKIP_UNIT_CHILD = /documentos do cliente|cota[cç][oõ]es|contrato|ficha de projeto|refer[eê]ncia|visita|meio ambiente|fundi[aá]rio|topografia|apresenta|reuni[oõ]es|caderno|aneel|engenharia|cronograma|mou/i;
const ENTREGA_RE = /proposta entregue/i;

export type Entry = { kind: 'dir'; name: string; node: DirNode } | { kind: 'file'; name: string; getFile: () => Promise<File> };
export interface DirNode { name: string; list(): Promise<Entry[]> }

export interface CalcFile { name: string; size: number; mtime: number; path: string; superado: boolean; rev: number; getFile: () => Promise<File> }
export interface Serie { serie: string; files: CalcFile[]; revs: number; escopo: string | null }
export interface Unidade { unit: UnitMeta; segs: string[]; entregaNames: string[]; series: Serie[] }
export interface ScanProgress { pastas: number; ofertas: number; atual: string; fim?: boolean }
/** Item ignorado na varredura (não interrompe a análise) */
export interface ScanIssue { path: string; erro: string }
type Listed = Entry[] & { partialError?: unknown };

/** Mensagem amigável para erros do File System Access API em pastas do Google Drive para Desktop */
export function explainFsError(e: unknown): string {
  const name = (e as { name?: string })?.name ?? ''; const msg = e instanceof Error ? e.message : String(e);
  if (name === 'NotFoundError') return 'não encontrado/inacessível (atalho do Drive, arquivo só online, removido durante a análise ou caminho com mais de 260 caracteres)';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'sem permissão de leitura';
  if (name === 'NotReadableError') return 'não foi possível ler (arquivo aberto/bloqueado ou ainda sincronizando)';
  return msg;
}

/** Item ignorado que pode deixar uma oferta desatualizada (dentro de "Estudo de Custo" ou planilha de cálculo) */
export interface IgnoradoCritico extends ScanIssue {
  /** Código da oferta (ex.: 2026-007), quando identificável pela pasta */
  cod: string | null;
  /** Caracteres do caminho a partir da pasta escolhida (o navegador não informa o caminho absoluto) */
  tamanho: number;
}
/** Separa os itens ignorados críticos (planilhas de cálculo possivelmente não lidas) dos demais */
export function classificarIgnorados(issues: ScanIssue[]): { criticos: IgnoradoCritico[]; outros: ScanIssue[] } {
  const criticos: IgnoradoCritico[] = []; const outros: ScanIssue[] = [];
  for (const i of issues) {
    const segs = i.path.split(' / ');
    const est = segs.findIndex((s) => ESTUDO_RE.test(s));
    if (est < 0 && !CALC_EXT_RE.test(segs[segs.length - 1] ?? '')) { outros.push(i); continue; }
    const unidade = est > 0 ? segs.slice(0, est) : segs.slice(0, -1);
    criticos.push({ ...i, cod: unidade.length > 1 ? unitMeta(unidade).cod : null, tamanho: segs.join('\\').length });
  }
  return { criticos, outros };
}

/* ---- adaptadores ---- */
export function fromHandle(h: FileSystemDirectoryHandle): DirNode {
  return {
    name: h.name,
    async list() {
      const out: Listed = [];
      try {
        // @ts-expect-error values() existe nos navegadores Chromium
        for await (const e of h.values() as AsyncIterable<FileSystemHandle>) {
          if (e.kind === 'directory') out.push({ kind: 'dir', name: e.name, node: fromHandle(e as FileSystemDirectoryHandle) });
          else out.push({ kind: 'file', name: e.name, getFile: () => (e as FileSystemFileHandle).getFile() });
        }
      } catch (err) {
        // Drive para Desktop: uma entrada problemática interrompe o iterador — mantém o que já foi listado
        if (!out.length) throw err;
        out.partialError = err;
      }
      return out;
    },
  };
}
interface VDir { name: string; dirs: Map<string, VDir>; files: File[] }
export function fromFileList(files: File[]): DirNode {
  const root: VDir = { name: '', dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = (f.webkitRelativePath || f.name).split('/'); let n = root;
    if (!root.name) root.name = parts[0];
    for (let i = 1; i < parts.length - 1; i++) { if (!n.dirs.has(parts[i])) n.dirs.set(parts[i], { name: parts[i], dirs: new Map(), files: [] }); n = n.dirs.get(parts[i])!; }
    n.files.push(f);
  }
  const wrap = (n: VDir): DirNode => ({ name: n.name, async list() {
    return [...[...n.dirs.values()].map((d): Entry => ({ kind: 'dir', name: d.name, node: wrap(d) })), ...n.files.map((f): Entry => ({ kind: 'file', name: f.name, getFile: async () => f }))];
  } });
  return wrap(root);
}

export async function scanRoot(root: DirNode, onProgress: (p: ScanProgress) => void = () => {}, onIssue: (i: ScanIssue) => void = () => {}): Promise<Unidade[]> {
  const units: Unidade[] = [];
  const issue = (path: string[], e: unknown) => onIssue({ path: path.join(' / '), erro: explainFsError(e) });
  const list = async (node: DirNode, path: string[]): Promise<Entry[]> => {
    try { const r = (await node.list()) as Listed; if (r.partialError) issue(path, r.partialError); return r; }
    catch (e) { issue(path, e); return []; }
  }; const prog: ScanProgress = { pastas: 0, ofertas: 0, atual: '' };
  const tick = (p: string) => { prog.pastas++; prog.atual = p; if (prog.pastas % 5 === 0) onProgress({ ...prog }); };
  type Nested = { node: DirNode; segs: string[]; kids: Entry[] };

  async function collectCalc(node: DirNode, segs: string[], depth: number, out: CalcFile[], nested: Nested[]) {
    tick(segs.join(' / '));
    for (const e of await list(node, segs)) {
      if (e.kind === 'dir') {
        if (SKIP_DIR_RE.test(e.name) || depth > 5) continue;
        const kids = await list(e.node, [...segs, e.name]);
        if (kids.some((k) => k.kind === 'dir' && ESTUDO_RE.test(k.name))) { nested.push({ node: e.node, segs: [...segs, e.name], kids }); continue; }
        await collectCalc(e.node, [...segs, e.name], depth + 1, out, nested);
      } else if (CALC_EXT_RE.test(e.name) && !e.name.startsWith('~$')) {
        let f: File; try { f = await e.getFile(); } catch (err) { issue([...segs, e.name], err); continue; }
        if (f.size < MIN_CALC_BYTES) continue;
        out.push({ name: e.name, size: f.size, mtime: f.lastModified, path: [...segs, e.name].join('/'), superado: SUPERADO_RE.test(segs.join('/')), rev: revOf(e.name), getFile: e.getFile });
      }
    }
  }

  async function visitUnit(segs: string[], kids: Entry[]) {
    const estudos = kids.filter((k): k is Extract<Entry, { kind: 'dir' }> => k.kind === 'dir' && ESTUDO_RE.test(k.name));
    const entregaDir = kids.find((k): k is Extract<Entry, { kind: 'dir' }> => k.kind === 'dir' && ENTREGA_RE.test(k.name));
    const entregaNames = entregaDir ? (await list(entregaDir.node, [...segs, entregaDir.name])).filter((x) => x.kind === 'dir').map((x) => x.name) : [];
    const files: CalcFile[] = []; const nested: Nested[] = [];
    for (const e of estudos) await collectCalc(e.node, [...segs, e.name], 1, files, nested);
    for (const n of nested) await visitUnit(n.segs, n.kids);
    if (!files.length && nested.length) return; // pasta-contêiner de leilão
    const unit = unitMeta(segs);
    const map = new Map<string, CalcFile[]>();
    for (const f of files) { const s = serieOf(f.name); if (!map.has(s)) map.set(s, []); map.get(s)!.push(f); }
    const series: Serie[] = [...map.entries()].map(([serie, fs]) => {
      fs.sort((a, b) => Number(a.superado) - Number(b.superado) || b.rev - a.rev || b.mtime - a.mtime);
      return { serie, files: fs, revs: new Set(fs.map((f) => f.rev).filter((r) => r >= 0)).size, escopo: null };
    });
    for (const s of series) s.escopo = series.length > 1 ? escopoLabel(s.serie, unit) : null;
    units.push({ unit, segs, entregaNames, series });
    prog.ofertas++; onProgress({ ...prog });
  }

  async function walk(node: DirNode, segs: string[], depth: number): Promise<void> {
    tick(segs.join(' / '));
    const kids = await list(node, segs);
    if (kids.some((k) => k.kind === 'dir' && ESTUDO_RE.test(k.name)) && !ESTUDO_RE.test(node.name)) return visitUnit(segs, kids);
    if (depth >= 3) return;
    for (const k of kids) if (k.kind === 'dir' && !SKIP_DIR_RE.test(k.name) && !SKIP_UNIT_CHILD.test(k.name)) await walk(k.node, [...segs, k.name], depth + 1);
  }

  await walk(root, [root.name], 0);
  onProgress({ ...prog, fim: true });
  return units;
}
