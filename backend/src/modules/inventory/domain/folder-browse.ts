// Regras da navegação e do registro de pasta raiz (add-folder-browser, fix-nested-root-folders): pastas mostradas e
// sobreposição com as pastas já registradas. A comparação de caminhos é a comum (sem caixa no Windows, raiz de unidade).
import { isInside, samePath } from '../../../shared/domain/file-paths.js';

export { isInside, samePath };

/** Pastas ocultas e de sistema não aparecem na navegação. */
export const isBrowsableFolder = (name: string) => !name.startsWith('.') && !/^(\$RECYCLE\.BIN|System Volume Information)$/i.test(name);

/**
 * Sobreposição com as pastas raiz registradas: a pasta contém uma registrada ou está dentro de uma. A mesma pasta não é
 * sobreposição (registrar de novo só inventaria). Null quando não há sobreposição.
 */
export function rootOverlap(candidate: string, registered: readonly string[]): { kind: 'contains' | 'inside'; path: string } | null {
  for (const r of registered) {
    if (samePath(r, candidate)) continue;
    if (isInside(candidate, r)) return { kind: 'contains', path: r };
    if (isInside(r, candidate)) return { kind: 'inside', path: r };
  }
  return null;
}

/** Motivo da recusa de uma pasta aninhada, para a tela e para o registro. */
export function overlapReason(candidate: string, o: { kind: 'contains' | 'inside'; path: string }): string {
  return o.kind === 'contains'
    ? `A pasta "${candidate}" contém a pasta já registrada "${o.path}": os mesmos arquivos seriam inventariados duas vezes.`
    : `A pasta "${candidate}" está dentro da pasta já registrada "${o.path}": os arquivos dela já são inventariados.`;
}

/** Pastas do sistema que uma pasta raiz não pode conter: a de destino (onde o sistema escreve) e a de templates. */
export function systemFolderReason(candidate: string, system: { outputDir: string; templatesDir: string }): string | null {
  if (isInside(candidate, system.outputDir)) {
    return `A pasta "${candidate}" contém a pasta de destino dos arquivos gerados ("${system.outputDir}"): escolha a pasta das propostas.`;
  }
  if (isInside(candidate, system.templatesDir)) {
    return `A pasta "${candidate}" contém a pasta de templates ("${system.templatesDir}"): escolha a pasta das propostas.`;
  }
  return null;
}
