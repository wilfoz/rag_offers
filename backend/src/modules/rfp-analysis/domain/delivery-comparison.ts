/**
 * Comparação entre remessas de documentos do cliente. Cumulativa: o estado numa remessa é, por família, o
 * documento mais recente entregue até ela. As remessas são pastas acumulativas: a ausência numa remessa não é
 * remoção; removido é o documento cujo arquivo saiu do inventário.
 */
import { fold } from '../../documents/domain/text-normalization.js';
import { revisionRank } from '../../documents/domain/revision-family.js';

export interface DeliveryDocument {
  id: string; familyKey: string; name: string; deliveryDate: string | null; revision: string | null; hash: string | null;
  modifiedAt: Date; removed: boolean;
}

export interface ChangedDocument { before: DeliveryDocument; after: DeliveryDocument }
export interface DeliveryComparison { added: DeliveryDocument[]; removed: DeliveryDocument[]; changed: ChangedDocument[] }

/** Mais recente por família: revisão mais alta, depois remessa, depois data do arquivo. */
function latest(docs: DeliveryDocument[]): Map<string, DeliveryDocument> {
  const out = new Map<string, DeliveryDocument>();
  for (const d of docs) {
    const cur = out.get(d.familyKey);
    if (!cur) { out.set(d.familyKey, d); continue; }
    const key = (x: DeliveryDocument) => [revisionRank(x.revision), x.deliveryDate ?? '', x.modifiedAt.getTime()] as const;
    const [a, b] = [key(d), key(cur)];
    if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))) out.set(d.familyKey, d);
  }
  return out;
}

export function compareDeliveries(docs: DeliveryDocument[], from: string, to: string): DeliveryComparison {
  if (from >= to) throw new Error('A remessa de origem deve ser anterior à de destino');
  const upTo = (date: string) => latest(docs.filter((d) => d.deliveryDate !== null && d.deliveryDate <= date));
  const a = upTo(from), b = upTo(to);
  const added: DeliveryDocument[] = [], changed: ChangedDocument[] = [], removed: DeliveryDocument[] = [];
  for (const [family, after] of b) {
    const before = a.get(family);
    if (!before) { if (!after.removed) added.push(after); continue; }
    if (before.id !== after.id && (!before.hash || !after.hash || before.hash !== after.hash)) changed.push({ before, after });
  }
  for (const d of a.values()) if (d.removed) removed.push(d);
  const byName = (x: { name: string }, y: { name: string }) => x.name.localeCompare(y.name, 'pt-BR');
  return { added: added.sort(byName), removed: removed.sort(byName), changed: changed.sort((x, y) => byName(x.after, y.after)) };
}

export interface ChunkPiece { position: number; locator: string; content: string }
export interface Sentence { text: string; locator: string }

/** Remonta o texto dos trechos descontando a sobreposição entre trechos vizinhos do mesmo local. */
export function rebuildUnits(chunks: ChunkPiece[]): { locator: string; text: string }[] {
  const units: { locator: string; text: string }[] = [];
  for (const c of [...chunks].sort((x, y) => x.position - y.position)) {
    const last = units[units.length - 1];
    if (!last || last.locator !== c.locator) { units.push({ locator: c.locator, text: c.content }); continue; }
    let overlap = 0;
    for (let n = Math.min(400, last.text.length, c.content.length); n >= 20; n--) {
      if (last.text.endsWith(c.content.slice(0, n))) { overlap = n; break; }
    }
    last.text += (overlap ? '' : '\n') + c.content.slice(overlap);
  }
  return units;
}

const CLAUSE_LABEL = /^((cl[aá]usula|item|artigo|art\.|cap[ií]tulo|se[cç][aã]o|§)\s*)?[\dIVXL]+(\.\d+)*\.?$/i;

/** Rótulo da cláusula no início da frase ("Cláusula 5.1.", "14.3."), normalizado; null sem rótulo. */
export function clauseLabel(text: string): string | null {
  const m = /^((cl[aá]usula|item|artigo|art\.|cap[ií]tulo|se[cç][aã]o|§)\s*)?(\d+(\.\d+)*)\.?\s/i.exec(text);
  return m ? m[3] : null;
}

/** Frases por local, com hifenização de fim de linha desfeita e espaços normalizados. */
export function sentences(units: { locator: string; text: string }[]): Sentence[] {
  const out: Sentence[] = [];
  for (const u of units) {
    const text = u.text.replace(/-\n(?=[a-zà-ú])/g, '').replace(/\s+/g, ' ').trim();
    let heading = '';
    for (const s of text.split(/(?<=[.;:!?])\s+(?=[A-ZÀ-Ú0-9"“(])/)) {
      const t = s.trim();
      if (!t) continue;
      // "Cláusula 5.1." ou "5.1." sozinho é o rótulo da frase seguinte, não uma frase.
      if (CLAUSE_LABEL.test(t)) { heading += `${t} `; continue; }
      out.push({ text: heading + t, locator: u.locator });
      heading = '';
    }
    if (heading) out.push({ text: heading.trim(), locator: u.locator });
  }
  return out;
}

const norm = (s: string) => fold(s).replace(/[^a-z0-9%,.]+/g, ' ').trim();

type Op = { kind: 'equal' | 'delete' | 'insert'; a?: number; b?: number };

/** Diferença mínima entre duas listas (algoritmo de Myers), como sequência de operações. */
export class TooManyChangesError extends Error {}

export function myersDiff(a: string[], b: string[], maxEdits = 2500): Op[] {
  const n = a.length, m = b.length, max = n + m;
  const v = new Map<number, number>([[1, 0]]);
  const trace: Map<number, number>[] = [];
  outer: for (let d = 0; d <= max; d++) {
    if (d > maxEdits) throw new TooManyChangesError(`mais de ${maxEdits} frases alteradas`);
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? (v.get(k + 1) ?? 0) : (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v.set(k, x);
      if (x >= n && y >= m) break outer;
    }
  }
  const ops: Op[] = [];
  let x = n, y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const vd = trace[d], k = x - y;
    const prevK = k === -d || (k !== d && (vd.get(k - 1) ?? -1) < (vd.get(k + 1) ?? -1)) ? k + 1 : k - 1;
    const prevX = vd.get(prevK) ?? 0, prevY = prevX - prevK;
    while (x > prevX && y > prevY) { x--; y--; ops.push({ kind: 'equal', a: x, b: y }); }
    if (d > 0) { if (x === prevX) { y--; ops.push({ kind: 'insert', b: y }); } else { x--; ops.push({ kind: 'delete', a: x }); } }
  }
  return ops.reverse();
}

export interface ChangedPassage { key: string; locator: string; before: string; after: string }

/**
 * Trechos alterados: frases alteradas vizinhas viram um trecho, com o texto antes e depois e o local no documento
 * novo (ou no antigo, quando o trecho foi só retirado). Diferenças só de espaço ou acento não contam.
 */
export function changedPassages(before: Sentence[], after: Sentence[], limit = 200, maxEdits = 2500): { passages: ChangedPassage[]; truncated: boolean } {
  const ops = myersDiff(before.map((s) => norm(s.text)), after.map((s) => norm(s.text)), maxEdits);
  const passages: ChangedPassage[] = [];
  let cur: { del: Sentence[]; ins: Sentence[] } | null = null;
  const push = (del: Sentence[], ins: Sentence[]) => {
    const b = del.map((s) => s.text).join(' '), a = ins.map((s) => s.text).join(' ');
    if (norm(b) === norm(a)) return;
    const locator = ins[0]?.locator ?? del[0]?.locator ?? '';
    passages.push({ key: `${norm(b).slice(0, 80)}→${norm(a).slice(0, 80)}`, locator, before: b, after: a });
  };
  const flush = () => {
    if (!cur) return;
    // Cláusulas vizinhas alteradas: um trecho por cláusula quando os dois lados trazem os mesmos rótulos.
    const labels = (xs: Sentence[]) => xs.map((s) => clauseLabel(s.text));
    const ld = labels(cur.del), li = labels(cur.ins);
    if (ld.length > 1 && ld.every(Boolean) && ld.length === li.length && ld.every((l, i) => l === li[i])) {
      cur.del.forEach((s, i) => push([s], [cur!.ins[i]]));
    } else {
      push(cur.del, cur.ins);
    }
    cur = null;
  };
  for (const op of ops) {
    if (op.kind === 'equal') { flush(); continue; }
    cur ??= { del: [], ins: [] };
    if (op.kind === 'delete') cur.del.push(before[op.a!]); else cur.ins.push(after[op.b!]);
  }
  flush();
  return { passages: passages.slice(0, limit), truncated: passages.length > limit };
}
