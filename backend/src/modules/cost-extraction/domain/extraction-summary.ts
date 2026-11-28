import type { Finding, WorkbookExtraction } from '@rag-ofertas/spreadsheets';

/** Resumo de conferência da extração, mostrado na tela Planilha vigente. */
export interface ExtractionSummary {
  lines: { number: number; voltageKv: number | null; name: string; lengthKm: number | null; lengthSource: string | null; source: string | null }[];
  totalLengthKm: number | null;
  voltagesKv: number[];
  /** Onde estão as linhas na aba Datos ("Datos!B6:B8"). */
  linesSource: string | null;
  sheets: { expected: number; read: number; missing: string[]; byAlias: { official: string; actual: string }[]; series: number[] };
  formulaErrors: { total: number; bySheet: Record<string, number>; byType: Record<string, number> };
  identification: { status: 'matches' | 'mismatch' | 'not_compared'; details: string[] };
  length: { mismatches: { sheet: string; cell: string | null; detail: string }[] };
  positionMismatches: { sheet: string; expected: string | null; found: string | null; detail: string }[];
  missingLabels: number;
  /** Avisos da extração (blocos do histograma vazios, pessoal indireto zerado, R{n} sem extensão). */
  warnings: string[];
  /** Riscos extraídos (Risk{n}). */
  risks: number;
  recalculation: { mode: string | null; confirmable: false; message: string };
}

const countBy = (list: Finding[], key: (f: Finding) => string) => {
  const m: Record<string, number> = {};
  for (const f of list) m[key(f)] = (m[key(f)] ?? 0) + 1;
  return m;
};

/** @param identificationCompared a pasta tinha cliente (ou era estudo de leilão) para comparar com Info&Cond */
export function summarizeExtraction(x: WorkbookExtraction, identificationCompared: boolean): ExtractionSummary {
  const findings = x.findings;
  const errors = findings.filter((f) => f.kind === 'formula_error');
  const identification = findings.filter((f) => f.kind === 'identification_mismatch');
  const total = x.lines.length && x.lines.every((l) => l.lengthKm != null) ? x.lines.reduce((s, l) => s + l.lengthKm!, 0) : null;
  const refs = x.lines.map((l) => l.source.number).filter(Boolean);
  const mode = x.calcMode;
  return {
    lines: x.lines.map((l) => ({ number: l.number, voltageKv: l.voltageKv, name: l.name, lengthKm: l.lengthKm, lengthSource: l.lengthSource, source: l.source.lengthKm ?? null })),
    totalLengthKm: total,
    voltagesKv: [...new Set(x.lines.map((l) => l.voltageKv).filter((v): v is number => v != null))],
    linesSource: refs.length ? (refs.length > 1 ? `${refs[0]}:${refs[refs.length - 1].split('!')[1]}` : refs[0]) : null,
    sheets: { expected: x.sheets.expected.length, read: x.sheets.read.length, missing: x.sheets.missing, byAlias: x.sheets.byAlias, series: x.lines.map((l) => l.number) },
    formulaErrors: { total: errors.length, bySheet: countBy(errors, (f) => f.sheet ?? '?'), byType: countBy(errors, (f) => f.found ?? '?') },
    identification: {
      status: identification.length ? 'mismatch' : identificationCompared ? 'matches' : 'not_compared',
      details: identification.map((f) => f.detail),
    },
    length: { mismatches: findings.filter((f) => f.kind === 'length_mismatch').map((f) => ({ sheet: f.sheet ?? '', cell: f.cell ?? null, detail: f.detail })) },
    positionMismatches: findings.filter((f) => f.kind === 'position_mismatch').map((f) => ({ sheet: f.sheet ?? '', expected: f.expected ?? null, found: f.found ?? null, detail: f.detail })),
    missingLabels: findings.filter((f) => f.kind === 'missing_label').length,
    warnings: findings.filter((f) => f.kind === 'warning').map((f) => (f.sheet && !f.detail.includes(f.sheet) ? `${f.sheet}: ${f.detail}` : f.detail)),
    risks: x.rows.filter((r) => r.table === 'risks').length,
    recalculation: {
      mode, confirmable: false,
      message: mode === 'manual'
        ? 'Cálculo manual no último salvamento: os valores podem estar defasados'
        : 'Não é possível confirmar · valores do último salvamento',
    },
  };
}
