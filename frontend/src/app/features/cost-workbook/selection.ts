import type { CostStudySelectionInput, CostStudySelectionSummary } from '../../core/api/api.types';

export interface VersionChoice {
  /** Arquivo escolhido como vigente (o oficial). */
  current: string | null;
  /** Versão com REIDI e versão sem REIDI; uma delas, se indicada, é o vigente. */
  withReidi: string | null;
  withoutReidi: string | null;
}

/** Escolha da tela a partir da indicação gravada. */
export function initialChoice(selection: CostStudySelectionSummary[]): VersionChoice {
  const current = selection.find((s) => s.role === 'current');
  return {
    current: current?.fileId ?? null,
    withReidi: selection.find((s) => s.reidi === 'with_reidi')?.fileId ?? null,
    withoutReidi: selection.find((s) => s.reidi === 'without_reidi')?.fileId ?? null,
  };
}

/** Converte a escolha da tela na indicação da API, ou devolve o motivo de não poder gravar. */
export function buildSelection(scope: string, c: VersionChoice): { selection: CostStudySelectionInput } | { error: string } {
  if (!c.current) return { error: 'Escolha a versão vigente.' };
  if (c.withReidi && c.withReidi === c.withoutReidi) return { error: 'A mesma versão não pode ser com e sem REIDI.' };
  if ((c.withReidi || c.withoutReidi) && c.current !== c.withReidi && c.current !== c.withoutReidi) {
    return { error: 'A versão vigente deve ser a versão com REIDI ou a versão sem REIDI indicada.' };
  }
  const reidi = c.current === c.withReidi ? 'with_reidi' : c.current === c.withoutReidi ? 'without_reidi' : null;
  const other = reidi === 'with_reidi' ? c.withoutReidi : reidi === 'without_reidi' ? c.withReidi : null;
  return {
    selection: {
      scope,
      current: { fileId: c.current, reidi },
      variant: other ? { fileId: other, reidi: reidi === 'with_reidi' ? 'without_reidi' : 'with_reidi' } : null,
    },
  };
}
