// Comparação de caminhos de pasta e arquivo (add-native-folder-browse). No Windows os caminhos não diferenciam
// maiúsculas de minúsculas (e o realpath do Google Drive não corrige a caixa); a raiz de unidade ("G:\") já termina
// no separador. Só manipula texto: não acessa o sistema de arquivos.
import path from 'node:path';

/** Forma de comparação: caminho absoluto, sem separador no fim (exceto na raiz) e, no Windows, sem diferença de caixa. */
export function pathKey(p: string, platform: NodeJS.Platform = process.platform): string {
  let s = path.resolve(p);
  if (s.length > path.parse(s).root.length) s = s.replace(/[\/]+$/, '');
  return platform === 'win32' ? s.toLowerCase() : s;
}

/** Os dois caminhos são a mesma pasta. */
export const samePath = (a: string, b: string) => pathKey(a) === pathKey(b);

/** O caminho é a própria pasta raiz ou está dentro dela (raiz de unidade incluída). */
export function isInside(root: string, candidate: string): boolean {
  const r = pathKey(root), c = pathKey(candidate);
  return c === r || c.startsWith(r.endsWith(path.sep) ? r : r + path.sep);
}

/**
 * Caminho absoluto de um arquivo da oportunidade (pasta raiz, pasta da oportunidade e caminho relativo com "/"), ou
 * null quando sairia da pasta raiz.
 */
export function fileInRoot(root: string, folder: string, relative: string): string | null {
  const base = path.resolve(root);
  const file = path.resolve(base, folder, ...relative.split('/'));
  return isInside(base, file) && !samePath(base, file) ? file : null;
}
