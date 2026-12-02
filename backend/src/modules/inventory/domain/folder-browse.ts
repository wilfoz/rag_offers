// Navegação pelas pastas do servidor para registrar a pasta raiz (add-folder-browser): o caminho pedido é relativo à
// raiz de navegação (a pasta de propostas montada) e nunca pode sair dela.
import path from 'node:path';

export interface BrowsePath { absolute: string; relative: string }

/** Caminho relativo dentro da raiz; null quando é absoluto, tem ".." ou "." ou sai da raiz. */
export function resolveBrowsePath(root: string, relative: string | null | undefined): BrowsePath | null {
  const rel = (relative ?? '').replace(/\\/g, '/').trim();
  if (rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || path.isAbsolute(rel)) return null;
  const parts = rel.split('/').filter(Boolean);
  if (parts.some((p) => p === '..' || p === '.')) return null;
  const base = path.resolve(root);
  const absolute = path.resolve(base, ...parts);
  if (!isInside(base, absolute)) return null;
  return { absolute, relative: parts.join('/') };
}

/** O caminho é a própria raiz ou está dentro dela. */
export function isInside(root: string, candidate: string): boolean {
  const base = path.resolve(root), c = path.resolve(candidate);
  return c === base || c.startsWith(base.endsWith(path.sep) ? base : base + path.sep);
}

/** Pastas ocultas e de sistema não aparecem na navegação. */
export const isBrowsableFolder = (name: string) => !name.startsWith('.') && !/^(\$RECYCLE\.BIN|System Volume Information)$/i.test(name);

/** Trilha de navegação: a raiz e cada nível até a pasta atual. */
export function breadcrumb(rootName: string, relative: string): { name: string; path: string }[] {
  const parts = relative.split('/').filter(Boolean);
  return [{ name: rootName, path: '' }, ...parts.map((name, i) => ({ name, path: parts.slice(0, i + 1).join('/') }))];
}

/** Comparação de caminhos de pasta (sem barra no fim; no Windows, sem diferença de caixa). */
export const samePath = (a: string, b: string) => {
  const norm = (p: string) => path.resolve(p).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b);
};

/**
 * Sobreposição com as pastas raiz registradas (fix-nested-root-folders): a pasta contém uma registrada ou está dentro
 * de uma. A mesma pasta não é sobreposição (registrar de novo só inventaria). Null quando não há sobreposição.
 */
export function rootOverlap(candidate: string, registered: string[]): { kind: 'contains' | 'inside'; path: string } | null {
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
