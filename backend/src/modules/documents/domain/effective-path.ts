/**
 * Caminho efetivo de um arquivo para a classificação. Nos estudos de leilão, a seção de estudo de custo traz
 * uma pasta por lote, e cada lote repete as seções da oportunidade ("4 - Estudo de Custo/Lote 04/4 - Documentos
 * da Proposta/…"): a seção efetiva é a de dentro do lote.
 */
import { fold } from './text-normalization.js';

const NUMBERING = /^\s*\d+(?:\.\d+)*\s*(?:-\s*)?/;
export const stripNumbering = (folder: string): string => folder.replace(NUMBERING, '').replace(/\s+/g, ' ').trim() || folder.trim();

export interface EffectivePath {
  section: string | null;
  lot: string | null;
  /** Pastas abaixo da seção (remessa, subpastas), da externa para a interna. */
  folders: string[];
}

export function effectivePath(filePath: string, category: string): EffectivePath {
  const folders = filePath.split('/').filter(Boolean).slice(0, -1);
  if (!folders.length) return { section: null, lot: null, folders: [] };
  const first = stripNumbering(folders[0]);
  if (category === 'auction_study' && /estudos? de custo/.test(fold(first)) && folders.length >= 3) {
    return { section: stripNumbering(folders[2]), lot: folders[1].trim(), folders: folders.slice(3) };
  }
  if (category === 'auction_study' && /estudos? de custo/.test(fold(first)) && folders.length === 2) {
    return { section: first, lot: folders[1].trim(), folders: [] };
  }
  return { section: first, lot: null, folders: folders.slice(1) };
}
