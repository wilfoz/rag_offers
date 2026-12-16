// Lista de alterações entre duas revisões da proposta, campo a campo (por marcador e linha de transmissão).

/** Alteração de um campo entre duas revisões. */
export interface Change { key: string; label: string; line: number | null; kind: 'filled' | 'changed' | 'resolved' | 'pending'; before: string | null; after: string | null }

export interface ComparableField { key: string; label: string; line: number | null; status: 'filled' | 'pending'; value: string | null }

/** Campos que mudam a cada revisão por construção (revisão, números da proposta, data de emissão): ficam fora da lista. */
const BY_REVISION = new Set(['revision', 'proposal_number_pt', 'proposal_number_pc', 'issue_date', 'issue_date_long']);

const id = (f: ComparableField) => `${f.key}|${f.line ?? ''}`;

/** Preenchidos, alterados, pendências resolvidas e campos que voltaram a ficar pendentes; campos iguais ficam de fora. */
export function compareFields(previous: ComparableField[], next: ComparableField[]): Change[] {
  const before = new Map(previous.map((f) => [id(f), f]));
  const out: Change[] = [];
  for (const f of next) {
    if (BY_REVISION.has(f.key)) continue;
    const p = before.get(id(f));
    const base = { key: f.key, label: f.label, line: f.line, before: p?.value ?? null, after: f.value };
    if (!p) { if (f.status === 'filled') out.push({ ...base, kind: 'filled' }); continue; }
    if (p.status === 'pending' && f.status === 'filled') out.push({ ...base, kind: 'resolved' });
    else if (p.status === 'filled' && f.status === 'pending') out.push({ ...base, kind: 'pending' });
    else if (p.status === 'filled' && f.status === 'filled' && p.value !== f.value) out.push({ ...base, kind: 'changed' });
  }
  return out;
}

/** Subpasta de saída segura: relativa, sem "..", com separador "/". */
export function safeFolder(folder: string): string | null {
  const parts = folder.replace(/\\/g, '/').split('/').map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.some((p) => p === '..' || p === '.' || /[<>:"|?*\u0000-\u001f]/.test(p))) return null;
  return parts.join('/');
}
