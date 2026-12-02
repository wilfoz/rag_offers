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
