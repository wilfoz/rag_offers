import type { AnalysisStatus, AttachmentStatus, CostStudySelectionSummary, Opportunity, Reidi } from '../../core/api/api.types';

const TIME_ZONE = 'America/Sao_Paulo';
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TIME_ZONE });
const dateTimeFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE });
const numberFormat = new Intl.NumberFormat('pt-BR');

export const formatDate = (iso: string | null | undefined) => (iso ? dateFormat.format(new Date(iso)) : '');
export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTimeFormat.format(new Date(iso)) : '');
/** Data sem hora (AAAA-MM-DD), sem conversão de fuso. */
export const formatPlainDate = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
export const formatNumber = (n: number) => numberFormat.format(n);

export function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  if (bytes >= 1e3) return `${Math.round(bytes / 1e3).toLocaleString('pt-BR')} kB`;
  return `${bytes} B`;
}

/* ---------- Rótulos em português dos valores enumerados da API ---------- */

export const ANALYSIS_STATUS_LABEL: Record<AnalysisStatus, string> = {
  not_analyzed: 'Não analisada',
  analyzing: 'Em análise',
  changed: 'Com alterações',
  analyzed: 'Analisada',
};

export const reidiLabel = (r: Reidi | null) => (r === 'with_reidi' ? 'com REIDI' : r === 'without_reidi' ? 'sem REIDI' : 'REIDI não indicado');
export const scopeLabel = (scope: string) => scope || 'Escopo único';

/**
 * Tipo da ocorrência da extração, como aparece na tabela "Ocorrências da extração".
 * Mantém o texto mostrado antes da tradução do código; tipo desconhecido aparece como veio.
 */
export const FINDING_KIND_LABEL: Record<string, string> = {
  formula_error: 'Erro de fórmula',
  missing_sheet: 'Aba ausente',
  sheet_by_alias: 'Aba pelo apelido',
  missing_label: 'Rótulo ausente',
  position_mismatch: 'Posição divergente',
  length_mismatch: 'Extensão divergente',
  identification_mismatch: 'Identificação divergente',
  warning: 'Aviso',
};
export const findingKindLabel = (kind: string) => FINDING_KIND_LABEL[kind] ?? kind;

/** "2026-050 · ENGIE" ou "004-2026 · Estudo de leilão". */
export function opportunityLabel(o: Pick<Opportunity, 'code' | 'client' | 'category' | 'folder'>): string {
  if (o.category === 'auction_study') return `${o.code} · Estudo de leilão`;
  if (o.category === 'non_standard') return o.code ? `${o.code} · ${o.folder}` : o.folder;
  return `${o.code} · ${o.client}`;
}

/** Cabeçalho: código, tipo, cliente e empreendimento (o que houver). */
export function opportunityFullLabel(o: Pick<Opportunity, 'code' | 'projectType' | 'client' | 'project' | 'category' | 'folder'>): string {
  if (o.category === 'auction_study') return `${o.code} · Estudo de leilão`;
  const parts = [o.code, o.projectType, o.client, o.project].filter(Boolean);
  return parts.length ? parts.join(' · ') : o.folder;
}

/** Resumo da planilha vigente indicada ("R2 · com REIDI"), por escopo quando houver mais de um. */
export function currentSelectionSummary(selections: CostStudySelectionSummary[], scope?: string): string | null {
  const current = selections.filter((x) => x.role === 'current' && (scope === undefined || x.scope === scope));
  if (!current.length) return null;
  return current.map((x) => `${x.scope ? `${x.scope}: ` : ''}${x.revision ?? 'revisão não identificada'} · ${reidiLabel(x.reidi)}`).join(' · ');
}

/* ---------- Documentos da proposta (add-proposal-documents) ---------- */

export type AttachmentTag = 'tag-neutral' | 'tag-accent' | 'tag-accent-2' | 'tag-outline';

/**
 * Situação de um documento anexado: rótulo curto, etiqueta e complemento (motivo, erro ou arquivo de mesmo conteúdo).
 * `justAttached` muda "Analisado em" para "Já analisado em" (resposta do anexo); `queued` acrescenta "na fila".
 */
export function attachmentLabel(
  s: { status: AttachmentStatus; date: string | null; detail: string | null },
  options: { justAttached?: boolean; queued?: boolean } = {},
): { label: string; tag: AttachmentTag; detail: string | null } {
  const when = s.date ? ` em ${formatDate(s.date)}` : '';
  switch (s.status) {
    case 'analyzed': return { label: `${options.justAttached ? 'Já analisado' : 'Analisado'}${when}`, tag: 'tag-neutral', detail: null };
    case 'same_content': return { label: 'Mesmo conteúdo, já analisado', tag: 'tag-neutral', detail: s.detail ? `Igual a ${s.detail}` : null };
    case 'queued': return { label: 'Na fila', tag: 'tag-accent', detail: null };
    case 'analyzing': return { label: 'Em análise', tag: 'tag-accent', detail: null };
    case 'changed': return { label: `Mudou desde a análise${when}${options.queued ? ' · na fila' : ''}`, tag: 'tag-accent-2', detail: null };
    case 'to_analyze': return { label: 'A analisar', tag: 'tag-accent-2', detail: null };
    case 'out_of_scope': return { label: 'Fora da análise', tag: 'tag-outline', detail: s.detail };
    case 'cloud_only': return { label: 'Apenas na nuvem', tag: 'tag-outline', detail: s.detail };
    case 'failed': return { label: 'Falha na análise', tag: 'tag-accent-2', detail: s.detail };
    case 'unreadable': return { label: `Erro de leitura${options.queued ? ' · na fila' : ''}`, tag: 'tag-accent-2', detail: s.detail };
    case 'removed': return { label: 'Removido da pasta', tag: 'tag-outline', detail: s.detail };
  }
}
