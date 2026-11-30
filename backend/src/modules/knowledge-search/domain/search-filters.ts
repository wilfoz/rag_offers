/** Filtros da consulta: oportunidade, cliente, tipo de documento, tensão e período; por padrão só revisões vigentes. */
import { DOCUMENT_KINDS, type DocumentKind } from '../../documents/domain/document-kind.js';

export interface SearchFilters {
  opportunityIds: string[];
  clients: string[];
  kinds: DocumentKind[];
  voltagesKv: number[];
  /** Período pela data da remessa (ou do arquivo, quando não há remessa), AAAA-MM-DD. */
  from: string | null;
  to: string | null;
  currentOnly: boolean;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);

/** Normaliza e confere os filtros recebidos; devolve os motivos de recusa. */
export function parseFilters(input: Record<string, unknown> | undefined): { filters: SearchFilters; errors: string[] } {
  const i = input ?? {};
  const errors: string[] = [];
  const opportunityIds = list(i.opportunityIds).map(String).filter((x) => { const ok = /^\d+$/.test(x); if (!ok) errors.push(`Oportunidade inválida: ${x}`); return ok; });
  const clients = list(i.clients).map((x) => String(x).trim()).filter(Boolean);
  const kinds = list(i.kinds).map(String).filter((k) => { const ok = DOCUMENT_KINDS.includes(k as DocumentKind); if (!ok) errors.push(`Tipo de documento inválido: ${k}`); return ok; }) as DocumentKind[];
  const voltagesKv = list(i.voltagesKv).map(Number).filter((v) => { const ok = Number.isFinite(v) && v > 0; if (!ok) errors.push(`Tensão inválida: ${v}`); return ok; });
  const from = i.from ? String(i.from) : null;
  const to = i.to ? String(i.to) : null;
  if (from && !DATE.test(from)) errors.push('Data inicial no formato AAAA-MM-DD');
  if (to && !DATE.test(to)) errors.push('Data final no formato AAAA-MM-DD');
  if (from && to && from > to) errors.push('A data inicial é posterior à final');
  return { filters: { opportunityIds, clients, kinds, voltagesKv, from, to, currentOnly: i.currentOnly === undefined ? true : i.currentOnly === true || i.currentOnly === 'true' }, errors };
}
