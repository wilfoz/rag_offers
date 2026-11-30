/** Arquivos idênticos (mesmo hash) numa oportunidade: um documento oficial e os demais apontando para ele. */
import { fold } from './text-normalization.js';

export interface DuplicateCandidate { id: string; hash: string | null; section: string | null; parentId: string | null }
export interface DuplicateDecision { duplicateOf: string | null; delivered: boolean }

export const isDeliveredSection = (section: string | null) => /proposta entregue/.test(fold(section ?? ''));

/**
 * O de Proposta Entregue é o oficial e fica marcado como entregue; sem ele, o mais antigo (menor id).
 * Documentos sem hash nunca são duplicados.
 */
export function resolveDuplicates(docs: DuplicateCandidate[]): Map<string, DuplicateDecision> {
  const out = new Map<string, DuplicateDecision>();
  const groups = new Map<string, DuplicateCandidate[]>();
  for (const d of docs) {
    out.set(d.id, { duplicateOf: null, delivered: isDeliveredSection(d.section) });
    if (d.hash) groups.set(d.hash, [...(groups.get(d.hash) ?? []), d]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => Number(a.id) - Number(b.id));
    const official = sorted.find((d) => isDeliveredSection(d.section)) ?? sorted[0];
    for (const d of sorted) if (d.id !== official.id) out.set(d.id, { duplicateOf: official.id, delivered: isDeliveredSection(d.section) });
  }
  return out;
}
