// Remoção de pasta raiz (add-root-folder-management): remover desativa e guarda os dados; apagar os dados só vale para
// pasta já removida e com o nome dela digitado. Os arquivos originais nunca são tocados.
import type { RootFolder } from './entities.js';

export const isRemoved = (r: Pick<RootFolder, 'removedAt'>) => r.removedAt !== null;

/** Por que a pasta não pode ser inventariada, ou null. */
export function inventoryRefusal(r: Pick<RootFolder, 'name' | 'removedAt'>): string | null {
  return isRemoved(r) ? `A pasta "${r.name}" foi removida: registre-a de novo para voltar a inventariá-la.` : null;
}

/** Por que os dados da pasta não podem ser apagados, ou null. O nome digitado precisa ser igual ao da pasta. */
export function purgeRefusal(r: Pick<RootFolder, 'name' | 'removedAt'>, typedName: string | null | undefined): string | null {
  if (!isRemoved(r)) return `A pasta "${r.name}" está ativa: remova-a antes de apagar os dados.`;
  if ((typedName ?? '').trim() !== r.name) return `Digite o nome da pasta, "${r.name}", para confirmar.`;
  return null;
}
