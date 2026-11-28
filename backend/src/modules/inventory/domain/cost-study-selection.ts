/** Indicação, pelo orçamentista, da planilha vigente de estudo de custo de um escopo. */
import { costWorkbookScope } from './cost-scope.js';
import type { FileState } from './file-path.js';
import type { OpportunityCategory } from './opportunity-folder.js';

export type Reidi = 'with_reidi' | 'without_reidi';
export type SelectionRole = 'current' | 'variant';

export interface CostStudySelectionInput {
  scope: string;
  current: { fileId: string; reidi: Reidi | null };
  variant?: { fileId: string; reidi: Reidi } | null;
}

export interface SelectableFile { id: string; opportunityId: string; path: string; name: string; size: number; state: FileState }

/**
 * Confere a indicação: a variante é outro arquivo, com a outra classificação de REIDI, e só existe se o vigente foi
 * classificado; os arquivos são da oportunidade, estão na pasta e são planilhas de custo do escopo.
 * Devolve o motivo da recusa, ou null.
 */
export function validateSelection(
  input: CostStudySelectionInput, opportunity: { id: string; category: OpportunityCategory }, files: SelectableFile[],
): string | null {
  const scope = input.scope ?? '';
  if (input.variant) {
    if (input.variant.fileId === input.current.fileId) return 'A variante deve ser outro arquivo.';
    if (!input.current.reidi) return 'Classifique o vigente como com ou sem REIDI antes de indicar a variante.';
    if (input.variant.reidi === input.current.reidi) return 'A variante deve ter a outra classificação de REIDI.';
  }
  for (const id of [input.current.fileId, ...(input.variant ? [input.variant.fileId] : [])]) {
    const f = files.find((x) => x.id === id);
    if (!f || f.opportunityId !== opportunity.id) return `O arquivo ${id} não pertence a esta oportunidade.`;
    if (f.state === 'removed') return `O arquivo ${f.name} foi removido da pasta.`;
    if (costWorkbookScope(f, opportunity.category) !== scope) return `O arquivo ${f.name} não é uma planilha de custo do escopo "${scope || 'único'}".`;
  }
  return null;
}
