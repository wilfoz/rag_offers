import { CALC_EXT_RE, MIN_CALC_BYTES } from '@rag-ofertas/spreadsheets';
import type { OpportunityCategory } from './opportunity-folder.js';

export const COST_STUDY_SECTION_RE = /estudos? de custo/i;

/**
 * Escopo do estudo de custo: nos estudos de leilão, a subpasta do lote dentro da seção
 * de estudo de custo ("4 - Estudo de Custo/Lote 04/…" → "Lote 04"); nas demais, ''.
 * Devolve null se o arquivo não está na seção de estudo de custo.
 */
export function costScope(filePath: string, category: OpportunityCategory): string | null {
  const segments = filePath.split('/').filter(Boolean);
  if (segments.length < 2 || !COST_STUDY_SECTION_RE.test(segments[0])) return null;
  if (category !== 'auction_study') return '';
  return segments.length >= 3 ? segments[1].trim() : '';
}

/**
 * Escopo de uma planilha candidata a estudo de custo: planilha da seção de estudo de custo com "Calculo LT"
 * no nome ou com o tamanho típico da planilha de custo. Devolve null para os demais arquivos.
 */
export function costWorkbookScope(file: { path: string; name: string; size: number }, category: OpportunityCategory): string | null {
  if (!CALC_EXT_RE.test(file.name)) return null;
  const scope = costScope(file.path, category);
  if (scope === null) return null;
  return /c[aá]lculo\s*lt/i.test(file.name) || file.size >= MIN_CALC_BYTES ? scope : null;
}
