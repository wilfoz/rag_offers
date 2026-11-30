import type { Citation, DocumentKind, KnowledgeFilters } from '../../core/api/api.types';
import type { DocumentSource } from '../../core/source-panel/source';

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  client: 'Cliente', engineering: 'Engenharia', supplier: 'Fornecedor', aneel: 'ANEEL', proposal: 'Proposta',
  cost: 'Custo', contract: 'Contrato', internal: 'Gestão interna',
};

export type Period = 'any' | '6m' | '12m' | 'year';
export const PERIOD_LABEL: Record<Period, string> = { any: 'Qualquer período', '6m': 'Últimos 6 meses', '12m': 'Últimos 12 meses', year: 'Este ano' };

/** Estado do formulário de filtros; vazio significa "todos". */
export interface FilterForm { opportunityId: string; client: string; kind: DocumentKind | ''; voltageKv: string; period: Period; currentOnly: boolean }

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Período em datas AAAA-MM-DD, relativo a `today`. */
export function periodRange(period: Period, today = new Date()): { from: string | null; to: string | null } {
  if (period === 'any') return { from: null, to: null };
  if (period === 'year') return { from: `${today.getFullYear()}-01-01`, to: iso(today) };
  const from = new Date(today);
  from.setMonth(from.getMonth() - (period === '6m' ? 6 : 12));
  return { from: iso(from), to: iso(today) };
}

export function toFilters(f: FilterForm, today = new Date()): KnowledgeFilters {
  return {
    opportunityIds: f.opportunityId ? [f.opportunityId] : [],
    clients: f.client ? [f.client] : [],
    kinds: f.kind ? [f.kind] : [],
    voltagesKv: f.voltageKv ? [Number(f.voltageKv)] : [],
    ...periodRange(f.period, today),
    currentOnly: f.currentOnly,
  };
}

/** Rótulo da citação: arquivo, local (página ou seção) e revisão. */
export function citationLabel(c: Citation): string {
  const file = c.memberPath ? `${c.documentName} (em ${c.filePath.split('/').pop()})` : c.documentName;
  return [file, c.locator, c.revision ? `revisão ${c.revision}` : 'sem revisão', c.isCurrent ? null : 'revisão anterior'].filter(Boolean).join(' · ');
}

/** Origem para o painel: arquivo, local, remessa ou revisão e o trecho citado. */
export function citationSource(c: Citation): DocumentSource {
  return {
    kind: 'document',
    title: `${DOCUMENT_KIND_LABEL[c.kind] ?? c.kind} · ${c.opportunityFolder}`,
    value: c.documentName,
    file: { id: c.fileId, path: c.memberPath ? `${c.filePath} › ${c.memberPath}` : c.filePath },
    location: c.locator,
    delivery: [c.deliveryDate ? `remessa ${c.deliveryDate.split('-').reverse().join('/')}` : null, c.revision ? `revisão ${c.revision}` : null].filter(Boolean).join(' · ') || null,
    excerpt: c.quote,
  };
}

/** Partes do texto da resposta, separando as chamadas [n] para ligá-las às citações. */
export function answerParts(answer: string): { text: string; ref: number | null }[] {
  const parts: { text: string; ref: number | null }[] = [];
  let last = 0;
  for (const m of answer.matchAll(/\[(\d+)\]/g)) {
    if (m.index! > last) parts.push({ text: answer.slice(last, m.index), ref: null });
    parts.push({ text: m[0], ref: Number(m[1]) });
    last = m.index! + m[0].length;
  }
  if (last < answer.length) parts.push({ text: answer.slice(last), ref: null });
  return parts;
}
