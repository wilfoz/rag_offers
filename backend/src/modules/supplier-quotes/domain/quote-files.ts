// Cotações recebidas (add-supplier-quote-ranking): quais arquivos são cotações, de que categoria, fornecedor e lote,
// e qual é a revisão vigente de cada fornecedor. Funções puras sobre o caminho relativo à pasta da oportunidade.

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const noNumbering = (folder: string) => folder.replace(/^\s*\d+(?:\.\d+)*\s*(?:-\s*)?/, '').trim() || folder.trim();

const QUOTE_SECTION_RE = /cota[cç][oõ]es/i;
const RECEIVED_RE = /^recebidos?$/i;
const SUPPLY_RE = /^fornecimentos?$/i;
const EXCLUDED_RE = /^(enviados?|contratos?)$/i;
export const QUOTE_EXTENSIONS = new Set(['pdf', 'doc', 'docx']);

export interface QuoteLocation {
  /** Categoria: a pasta abaixo de "Recebido" (Sondagem, Engenharia…) ou "Fornecimentos". */
  category: string;
  /** Fornecedor: a pasta seguinte; null quando o arquivo está direto na categoria. */
  supplier: string | null;
  /** Número do lote citado nas pastas ou no nome ("Lote 4" → 4); null sem lote. */
  lot: number | null;
}

/** Localização da cotação pelo caminho; null quando o arquivo não é cotação recebida. */
export function quoteLocation(path: string): QuoteLocation | null {
  const parts = path.split('/').filter(Boolean);
  const name = parts[parts.length - 1] ?? '';
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  if (!QUOTE_EXTENSIONS.has(ext) || parts.length < 3 || !QUOTE_SECTION_RE.test(strip(parts[0]))) return null;
  const folders = parts.slice(1, -1).map((f) => noNumbering(f));
  if (folders.some((f) => EXCLUDED_RE.test(strip(f)))) return null;
  const received = folders.findIndex((f) => RECEIVED_RE.test(strip(f)));
  const supply = folders.findIndex((f) => SUPPLY_RE.test(strip(f)));
  let category: string, rest: string[];
  if (received >= 0) {
    // "3 - Cotações/3.2 - Recebido/<fornecedor>/…" (sem categoria) ou ".../Recebido/<categoria>/<fornecedor>/…".
    const below = folders.slice(received + 1);
    if (below.length >= 2) { category = below[0]; rest = below.slice(1); } else { category = 'Geral'; rest = below; }
  } else if (supply >= 0) {
    category = 'Fornecimentos';
    rest = folders.slice(supply + 1).filter((f) => !/^lote\s*\d+$/i.test(f));
  } else return null;
  // A pasta do fornecedor é a primeira que não é data/revisão.
  const supplier = rest.find((f) => !/^\d{1,2}[.\-/]\d{1,2}[.\-/]\d{4}/.test(f) && !/^r\d+$/i.test(f)) ?? null;
  const lotMatch = /\blote[\s_-]*(\d{1,2})\b/i.exec(strip(`${folders.join(' ')} ${name}`));
  return { category, supplier, lot: lotMatch ? Number(lotMatch[1]) : null };
}

const REV_RE = /(?:^|[\s_.\-(])(?:rev\.?\s?|r)(\d{1,2})(?=$|[\s_.\-)])/gi;

/** Revisão no nome ("Rev01", "_R01", "Rev.00", "REV01"); -1 sem revisão (a proposta original). */
export function quoteRevision(name: string): number {
  const base = name.replace(/\.[a-z0-9]+$/i, '');
  let last = -1;
  for (const m of base.matchAll(REV_RE)) last = Number(m[1]);
  return last;
}

/** Nome-base da família: sem extensão, revisão, cópia " (1)" e espaços repetidos. */
export function familyKey(name: string): string {
  return strip(name.replace(/\.[a-z0-9]+$/i, ''))
    .replace(/\(\d+\)/g, ' ')
    .replace(REV_RE, ' ')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export interface QuoteFile { id: string; path: string; name: string; modifiedAt: string; hash: string | null }

/** Vigente de cada família (maior revisão; no empate, a mais recente); as demais apontam para a vigente. */
export function currentRevisions<T extends QuoteFile>(files: T[]): { file: T; family: string; supersededBy: string | null }[] {
  const out: { file: T; family: string; supersededBy: string | null }[] = [];
  const groups = new Map<string, T[]>();
  for (const f of files) {
    const loc = quoteLocation(f.path);
    // O lote entra na chave: o mesmo nome de arquivo em "LOTE 4" e "LOTE 7" são cotações diferentes.
    const key = `${loc?.category ?? ''}|${loc?.supplier ?? ''}|${loc?.lot ?? ''}|${familyKey(f.name)}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  for (const [key, list] of groups) {
    const sorted = [...list].sort((a, b) => quoteRevision(b.name) - quoteRevision(a.name) || b.modifiedAt.localeCompare(a.modifiedAt));
    const head = sorted[0];
    for (const f of sorted) out.push({ file: f, family: key, supersededBy: f === head ? null : head.id });
  }
  return out;
}

/** Cotação do escopo: o lote citado é o número do escopo ("Lote 04"), ou a cotação não cita lote. */
export function inScope(lot: number | null, scope: string): boolean {
  if (!scope || lot === null) return true;
  const n = /(\d{1,2})/.exec(scope);
  return n ? Number(n[1]) === lot : true;
}
