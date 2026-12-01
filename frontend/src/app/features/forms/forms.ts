import type { FormRisk, FormsView, GeneratedForm } from '../../core/api/api.types';

export const RUN_STATUS_LABEL: Record<NonNullable<FormsView['riskRun']>['status'], string> = {
  queued: 'Na fila', running: 'Em andamento', completed: 'Concluída', failed: 'Falhou',
};

/** "N campos · M com fonte · K manuais", como na lateral do protótipo. */
export function fieldSummary(f: FormsView['forms'][number]): string {
  const withSource = f.fields.filter((x) => x.value).length;
  return `${f.fields.length + f.manual.length} campos · ${withSource} com fonte · ${f.manual.length} manuais`;
}

/** Riscos que entram na ficha (não descartados). */
export const keptRisks = (risks: FormRisk[]) => risks.filter((r) => !r.discarded);

/** Rótulo curto da origem de um risco: documento e página, ou aba e célula. */
export const originLabel = (s: FormRisk['sources'][number]) => (s.origin === 'workbook' ? `Planilha · ${s.ref}` : s.ref || 'Análise do RFP');

/** Fichas geradas de um tipo, mais recentes primeiro. */
export const generatedOf = (list: GeneratedForm[], form: GeneratedForm['form']) =>
  list.filter((g) => g.form === form).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Campos com fonte numa ficha gerada. */
export const filledCount = (g: GeneratedForm) => g.fields.filter((x) => x.status === 'filled').length;
