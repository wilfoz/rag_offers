import type { Compliance, RequirementCategory, RfpAnalysisView, RfpRequirement, RfpRisk, RiskResponsible, WorkbookFact } from '../../core/api/api.types';
import type { DocumentSource, WorkbookSource } from '../../core/source-panel/source';

export const CATEGORY_LABEL: Record<RequirementCategory, string> = {
  technical: 'Técnica', commercial: 'Comercial', contractual: 'Contratual', hse: 'SMS e meio ambiente',
};
export const COMPLIANCE_LABEL: Record<Compliance, string> = { complies: 'Atende', deviation: 'Desvio', to_clarify: 'A esclarecer' };
export const COMPLIANCE_TAG: Record<Compliance, string> = { complies: 'tag-accent', deviation: 'tag-accent-2', to_clarify: 'tag-neutral' };
export const RESPONSIBLE_LABEL: Record<RiskResponsible, string> = { contractor: 'Contratada', client: 'Cliente', shared: 'Compartilhado', not_defined: 'Não definido' };

const br = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : null);

/** "Minuta · página 3" na tabela. */
export function sourceShort(x: { documentName: string; locator: string }): string {
  return `${x.documentName.replace(/\.[a-z0-9]{2,5}$/i, '')} · ${x.locator}`;
}

/** Origem de uma exigência ou de um risco: arquivo, local, remessa e revisão e o trecho original. */
export function itemSource(x: RfpRequirement | RfpRisk, title: string): DocumentSource {
  const file = x.memberPath ? `${x.filePath ?? x.documentName} › ${x.memberPath}` : (x.filePath ?? x.documentName);
  return {
    kind: 'document', title, value: x.text,
    file: { id: x.fileId ?? undefined, path: file },
    location: x.locator,
    delivery: [x.deliveryDate ? `remessa ${br(x.deliveryDate)}` : null, x.revision ? `revisão ${x.revision}` : null].filter(Boolean).join(' · ') || null,
    excerpt: x.quote,
  };
}

/** Origem de um fato da planilha usado na sugestão: aba e célula da planilha vigente. */
export function factSource(f: WorkbookFact, workbook: RfpAnalysisView['costWorkbook']): WorkbookSource {
  return {
    kind: 'workbook', title: f.label, value: f.value,
    file: { id: workbook?.fileId ?? undefined, path: workbook?.path ?? workbook?.fileName ?? 'Planilha de custo vigente' },
    sheet: f.sheet, cell: f.cell ?? '—', revision: workbook?.revision ?? 'não identificada',
  };
}

export interface Filter { category: RequirementCategory | ''; compliance: Compliance | '' }

export function filterRequirements(list: RfpRequirement[], f: Filter): RfpRequirement[] {
  return list.filter((r) => (!f.category || r.category === f.category) && (!f.compliance || r.compliance === f.compliance));
}

export type DiffPart = { text: string; kind: 'same' | 'del' | 'ins' };

/** Diferença por palavras entre o texto antes e depois (até 400 palavras de cada lado; acima disso, tudo antes e tudo depois). */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.split(/\s+/).filter(Boolean), b = after.split(/\s+/).filter(Boolean);
  if (a.length > 400 || b.length > 400) return [{ text: before, kind: 'del' }, { text: after, kind: 'ins' }].filter((p) => p.text) as DiffPart[];
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const raw: DiffPart[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { raw.push({ text: a[i], kind: 'same' }); i++; j++; }
    else if (i < a.length && (j >= b.length || dp[i + 1][j] >= dp[i][j + 1])) { raw.push({ text: a[i], kind: 'del' }); i++; }
    else { raw.push({ text: b[j], kind: 'ins' }); j++; }
  }
  // Junta palavras vizinhas do mesmo tipo; dentro de um bloco alterado, o que saiu vem antes do que entrou.
  const out: DiffPart[] = [];
  for (const p of raw) {
    const last = out[out.length - 1];
    if (last && last.kind === p.kind) last.text += ` ${p.text}`;
    else out.push({ ...p });
  }
  return out;
}

/** Risco da contratada que o documento declara sem limite (limite não informado não conta). */
export function unbounded(r: Pick<RfpRisk, 'responsible' | 'limit'>): boolean {
  const t = (r.limit ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return r.responsible === 'contractor' && /sem limite|ilimitad|nao (ha|existe) limite|integralmente|sem teto/.test(t);
}

/** Resumo da seleção: documentos e trechos escolhidos. */
export function selectionSummary(docs: { id: string; chunkCount: number }[], selected: Set<string>) {
  const chosen = docs.filter((d) => selected.has(d.id));
  return { documents: chosen.length, chunks: chosen.reduce((s, d) => s + d.chunkCount, 0) };
}
