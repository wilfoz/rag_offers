import type { ExtractionReview, ExtractionSummary } from '../../core/api/api.types';
import type { WorkbookSource } from '../../core/source-panel/source';

/** Uma linha do bloco "Conferência da extração" (tela Planilha vigente). */
export interface ReviewRow {
  label: string;
  text?: string;
  tag?: { text: string; cssClass: 'tag-accent' | 'tag-accent-2' | 'tag-neutral' };
  notes: string[];
  pending?: boolean;
  source?: WorkbookSource;
}

const km = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

/** "Datos!B6:B8" → { sheet: "Datos", cell: "B6:B8" }. */
export function splitSourceRef(ref: string): { sheet: string; cell: string } {
  const i = ref.lastIndexOf('!');
  return i < 0 ? { sheet: '', cell: ref } : { sheet: ref.slice(0, i), cell: ref.slice(i + 1) };
}

/** Situação da extração para o cabeçalho do bloco. */
export function extractionState(r: ExtractionReview | null): { text: string; inProgress: boolean; error: string | null } {
  if (!r?.selection) return { text: 'Indique a planilha vigente para extrair', inProgress: false, error: null };
  const t = r.task;
  if (t && (t.status === 'pending' || t.status === 'running')) {
    return { text: t.status === 'pending' ? 'Extração na fila' : 'Extraindo a planilha…', inProgress: true, error: t.attempts > 0 && t.error ? t.error : null };
  }
  const e = r.extraction;
  if (!e) return { text: 'Planilha ainda não extraída', inProgress: false, error: null };
  if (e.status === 'failed') return { text: 'A última extração falhou', inProgress: false, error: e.error };
  if (e.status === 'running') return { text: 'Extraindo a planilha…', inProgress: true, error: null };
  return { text: e.isCurrent ? 'Extração da versão atual' : 'A planilha mudou depois da última extração', inProgress: false, error: null };
}

/** Linhas da conferência a partir do resumo gravado na extração. */
export function reviewRows(s: ExtractionSummary, file: { id: string; path: string }, revision: string, extractedAt: string | null): ReviewRow[] {
  const out: ReviewRow[] = [];
  const n = s.lines.length;
  const parts = [`${n} ${n === 1 ? 'linha' : 'linhas'}`];
  if (s.voltagesKv.length) parts.push(`${s.voltagesKv.join(' e ')} kV`);
  if (s.totalLengthKm != null) parts.push(`${km(s.totalLengthKm)} km`);
  const linesRef = s.linesSource ? splitSourceRef(s.linesSource) : null;
  out.push({
    label: 'Linhas encontradas',
    text: n ? parts.join(' · ') : 'Nenhuma linha na aba Datos',
    pending: !n,
    notes: s.lines.map((l) => `${l.number}. ${l.name}${l.lengthKm != null ? ` · ${km(l.lengthKm)} km` : ''}`),
    ...(linesRef && n ? {
      source: {
        kind: 'workbook', title: 'Linhas do projeto', value: parts.join(' · '), file, sheet: linesRef.sheet, cell: linesRef.cell, revision, extractedAt,
      } satisfies WorkbookSource,
    } : {}),
  });

  const series = s.sheets.series;
  const sheetNotes: string[] = [];
  if (s.sheets.missing.length) sheetNotes.push(`Ausentes: ${list(s.sheets.missing)} · as demais foram extraídas`);
  for (const a of s.sheets.byAlias) sheetNotes.push(`${a.official} reconhecida pelo nome ${a.actual}`);
  out.push({
    label: 'Abas lidas',
    text: `${s.sheets.read} de ${s.sheets.expected} previstas${series.length ? ` · séries ${series.length === 1 ? series[0] : `${series[0]} a ${series[series.length - 1]}`}` : ''}`,
    ...(s.sheets.missing.length ? { tag: { text: `${s.sheets.missing.length} ausente${s.sheets.missing.length > 1 ? 's' : ''}`, cssClass: 'tag-accent-2' as const } } : {}),
    notes: sheetNotes,
  });

  const fe = s.formulaErrors;
  out.push(fe.total
    ? {
      label: 'Erros de fórmula',
      tag: { text: `${fe.total} ${fe.total === 1 ? 'célula' : 'células'}`, cssClass: 'tag-accent-2' },
      notes: [`${list(Object.keys(fe.byType))} em ${list(Object.keys(fe.bySheet))} · gravadas como indisponíveis, não como zero`],
    }
    : { label: 'Erros de fórmula', text: 'Nenhum nas células lidas', notes: [] });

  const id = s.identification;
  out.push(id.status === 'mismatch'
    ? { label: 'Identificação', tag: { text: 'Divergente', cssClass: 'tag-accent-2' }, notes: id.details }
    : id.status === 'matches'
      ? { label: 'Identificação', text: 'Confere com a pasta', notes: [] }
      : { label: 'Identificação', text: 'Sem cliente na pasta para comparar · vale a identificação da pasta', pending: true, notes: [] });

  out.push(s.length.mismatches.length
    ? { label: 'Extensão', notes: s.length.mismatches.map((d) => d.detail), tag: { text: 'Divergente', cssClass: 'tag-accent-2' } }
    : { label: 'Extensão', text: 'R{n} confere com Datos · usada a de R{n}', notes: [] });

  out.push(s.risks
    ? { label: 'Riscos', text: `${s.risks} ${s.risks === 1 ? 'risco' : 'riscos'} em ${series.length === 1 ? `Risk${series[0]}` : `Risk${series[0]} a Risk${series[series.length - 1]}`}`, notes: [] }
    : { label: 'Riscos', text: 'Nenhum risco lido', pending: true, notes: [] });

  if (s.warnings?.length) out.push({ label: 'Avisos', tag: { text: `${s.warnings.length}`, cssClass: 'tag-accent-2' }, notes: s.warnings });

  if (s.positionMismatches.length) {
    const sheets = [...new Set(s.positionMismatches.map((p) => p.sheet))];
    out.push({
      label: 'Posição dos rótulos',
      tag: { text: `${s.positionMismatches.length} fora do lugar`, cssClass: 'tag-neutral' },
      notes: [`Em ${list(sheets)} · valores lidos pela posição do rótulo`],
    });
  }

  out.push({ label: 'Planilha recalculada', text: s.recalculation.message, pending: true, notes: [] });
  return out;
}

/** Situação da carga inicial (base.json) para o escopo. */
export function initialLoadNote(r: ExtractionReview | null): string | null {
  const loads = r?.initialLoad ?? [];
  if (!loads.length) return null;
  if (loads.every((x) => x.status === 'superseded')) return 'Os dados da carga inicial (base.json) foram substituídos por esta extração.';
  const calcError = loads.some((x) => x.baseCalcError) ? ' A base marca esta planilha com erro de cálculo.' : '';
  return `Até a extração, valem os dados da carga inicial (base.json), lidos de ${list(loads.map((x) => x.fileName))}.${calcError}`;
}
