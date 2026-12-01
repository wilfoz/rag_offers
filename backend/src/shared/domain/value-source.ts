// Origem de cada valor apresentado, no formato do painel de origem (app-shell): planilha, documento ou indicador calculado.

export interface SourceFile { id?: string; path: string }

export interface WorkbookSource { kind: 'workbook'; title: string; value: string; file: SourceFile; sheet: string; cell: string; revision: string; extractedAt?: string | null }
export interface DocumentSource { kind: 'document'; title: string; value: string; file: SourceFile; location: string; delivery?: string | null; excerpt?: string | null; extractedAt?: string | null }
export interface CalculatedSource { kind: 'calculated'; title: string; value: string; formula: string; terms: { name: string; value: string; source: FieldSource }[] }
export type FieldSource = WorkbookSource | DocumentSource | CalculatedSource;

/** Planilha de custo vigente: arquivo, revisão e data da extração. */
export interface WorkbookRef { extractionId: string; fileId: string | null; fileName: string; path: string | null; revision: string | null; extractedAt: string | null }

const nf = (d: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d });

/** Número em português: "349,62"; inteiros sem casas. */
export function fmtNumber(v: number, digits = 2): string { return nf(digits).format(v); }

/** "2026-04-10" → "10/04/2026" */
export function fmtDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** "R1!D48" → aba e célula; aba com "!" no nome também funciona (última ocorrência). */
export function splitRef(ref: string): { sheet: string; cell: string } {
  const i = ref.lastIndexOf('!');
  return i > 0 ? { sheet: ref.slice(0, i).replace(/^'|'$/g, ''), cell: ref.slice(i + 1) } : { sheet: ref, cell: '' };
}

export function workbookSource(wb: WorkbookRef, title: string, value: string, ref: string): WorkbookSource {
  const { sheet, cell } = splitRef(ref);
  return {
    kind: 'workbook', title, value, file: { ...(wb.fileId ? { id: wb.fileId } : {}), path: wb.path ?? wb.fileName }, sheet, cell,
    revision: wb.revision ? `${wb.revision} · vigente` : 'vigente', extractedAt: wb.extractedAt,
  };
}

export function calculated(title: string, value: string, formula: string, terms: CalculatedSource['terms']): FieldSource {
  // Um termo só: a origem é a do próprio termo, com o título do campo.
  if (terms.length === 1 && terms[0].source.kind !== 'calculated') return { ...terms[0].source, title, value };
  return { kind: 'calculated', title, value, formula, terms };
}

/** Faixa de células de uma lista da mesma coluna ("S1!Q20", "S1!Q25" → "S1!Q20:Q25"); colunas diferentes: a primeira célula e "…". */
export function cellRange(refs: string[]): string {
  const parsed = refs.filter(Boolean).map((r) => { const i = r.lastIndexOf('!'); const m = /^([A-Z]+)(\d+)$/.exec(r.slice(i + 1)); return { sheet: r.slice(0, i), col: m?.[1] ?? '', row: Number(m?.[2] ?? 0) }; });
  if (!parsed.length) return '';
  const cols = [...new Set(parsed.map((p) => p.col))];
  const rows = parsed.map((p) => p.row).filter((n) => n > 0);
  if (cols.length !== 1 || !rows.length) return refs[0];
  const [a, b] = [Math.min(...rows), Math.max(...rows)];
  return a === b ? `${parsed[0].sheet}!${cols[0]}${a}` : `${parsed[0].sheet}!${cols[0]}${a}:${cols[0]}${b}`;
}
