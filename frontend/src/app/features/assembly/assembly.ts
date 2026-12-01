import type { DraftChange, DraftField, ModelDocument, OpportunityFile, PriceSuggestion, ProposalDraft } from '../../core/api/api.types';
import type { DocumentSource, WorkbookSource } from '../../core/source-panel/source';
import { formatNumber } from '../../shared/formatting/formatting';

export const FILE_KIND_LABEL: Record<ProposalDraft['files'][number]['kind'], string> = {
  PT: 'Proposta Técnica', PC: 'Proposta Comercial', histogram: 'Histograma', prices: 'Planilha de preços do cliente', schedule: 'Cronograma do cliente',
};

export const CHANGE_LABEL: Record<DraftChange['kind'], string> = {
  filled: 'Preenchido', changed: 'Alterado', resolved: 'Pendência resolvida', pending: 'Voltou a ficar pendente',
};

export const SUGGESTION_LABEL: Record<PriceSuggestion['status'], string> = { suggested: 'Sugerida', confirmed: 'Confirmada', rejected: 'Recusada' };

/** Revisão mais recente (maior número). */
export function latestDraft(drafts: ProposalDraft[]): ProposalDraft | null {
  return drafts.reduce<ProposalDraft | null>((a, d) => (!a || d.revision > a.revision ? d : a), null);
}

/** "Campos do template: N de M com fonte". */
export function fieldCount(draft: ProposalDraft): { filled: number; total: number } {
  return { filled: draft.fields.filter((f) => f.status === 'filled').length, total: draft.fields.length };
}

/** Rótulo do campo com a linha de transmissão, quando é da tabela de características ou de preços. */
export const fieldLabel = (f: Pick<DraftField, 'label' | 'line' | 'key'>) =>
  f.line !== null && !f.label.includes(`L${f.line}`) ? `${f.label} · L${f.line}` : f.label;

/** Pendências da revisão: campos pendentes e o que sobrou de marcador ou de linha sem valor. */
export function draftPendings(draft: ProposalDraft): { label: string; reason: string }[] {
  return [
    ...draft.fields.filter((f) => f.status === 'pending').map((f) => ({ label: fieldLabel(f), reason: f.reason ?? 'sem fonte na base' })),
    ...draft.leftovers.map((l) => { const i = l.indexOf(': '); return i > 0 ? { label: l.slice(0, i), reason: l.slice(i + 2) } : { label: 'Documento', reason: l }; }),
  ];
}

/** Origem do fato da planilha de custo de uma sugestão. */
export function factSource(s: PriceSuggestion): WorkbookSource {
  return {
    kind: 'workbook', title: s.fact.label, value: formatNumber(s.fact.value),
    file: { ...(s.fact.fileId ? { id: s.fact.fileId } : {}), path: s.fact.file }, sheet: s.fact.sheet, cell: s.fact.cell, revision: s.fact.revision ?? '',
  };
}

/** Origem do modelo do cliente (documento da remessa). */
export function modelSource(d: ModelDocument, title: string): DocumentSource {
  return {
    kind: 'document', title, value: d.name, file: { id: d.fileId, path: d.path }, location: d.memberPath ? `Dentro do ZIP: ${d.memberPath}` : 'Modelo do cliente',
    delivery: [d.deliveryDate ? `Remessa de ${d.deliveryDate.split('-').reverse().join('/')}` : null, d.revision ? `revisão ${d.revision}` : null].filter(Boolean).join(' · ') || null,
  };
}

/** Arquivos que podem ser indicados como complementares: do escopo, não removidos, já analisados; os mais recentes primeiro. */
export function complementaryCandidates(files: OpportunityFile[], scope: string): OpportunityFile[] {
  return files
    .filter((f) => f.state !== 'removed' && f.analysisStatus === 'analyzed' && (!scope || f.path.split('/').includes(scope)))
    .sort((a, b) => (b.deliveryDate ?? '').localeCompare(a.deliveryDate ?? '') || a.path.localeCompare(b.path));
}

/** Nome do documento que a revisão monta, pelo tipo; para os botões "Abrir minuta". */
export const draftFile = (d: ProposalDraft | null, kind: 'PT' | 'PC') => d?.files.find((f) => f.kind === kind) ?? null;
