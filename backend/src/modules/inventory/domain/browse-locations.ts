// Locais de navegação para registrar a pasta raiz (add-native-folder-browse): as unidades do computador ou os locais de
// BROWSE_ROOTS. A navegação parte de "Este computador" e nunca sai dos locais. Os atalhos de pasta do Google Drive para
// desktop (arquivos "X.lnk" ilegíveis) abrem o destino em <unidade>\.shortcut-targets-by-id\<id>\X.
import path from 'node:path';
import { isInside, pathKey } from '../../../shared/domain/file-paths.js';

export const COMPUTER_NAME = 'Este computador';
export const SHORTCUT_TARGETS_DIR = '.shortcut-targets-by-id';

/** Local de partida da navegação: uma unidade (C:\) ou um caminho de BROWSE_ROOTS. */
export interface BrowseLocation { name: string; path: string }

export const toLocation = (p: string): BrowseLocation => {
  const abs = path.resolve(p);
  return { name: abs, path: abs };
};

/** Local que contém o caminho (o mais específico), ou null fora dos locais. */
export function locationOf(locations: readonly BrowseLocation[], p: string): BrowseLocation | null {
  const found = locations.filter((l) => isInside(l.path, p));
  return found.sort((a, b) => pathKey(b.path).length - pathKey(a.path).length)[0] ?? null;
}

/**
 * Caminho absoluto pedido na navegação: sem "." nem "..", resolvido e dentro de um local. Null quando é relativo, tem
 * "." ou "..", ou fica fora dos locais.
 */
export function resolveBrowsePath(locations: readonly BrowseLocation[], raw: string): { absolute: string; location: BrowseLocation } | null {
  const p = raw.trim();
  if (!p || !path.isAbsolute(p)) return null;
  if (p.split(/[\\/]+/).some((s) => s === '.' || s === '..')) return null;
  const absolute = normalizeFolderPath(p);
  const location = locationOf(locations, absolute);
  return location ? { absolute, location } : null;
}

/** Caminho de pasta resolvido, sem separador no fim (exceto na raiz da unidade, "G:\"). */
export function normalizeFolderPath(p: string): string {
  const s = path.resolve(p.trim());
  return s.length > path.parse(s).root.length ? s.replace(/[\\/]+$/, '') : s;
}

/** Trilha de navegação: "Este computador", o local e cada nível até a pasta. */
export function breadcrumb(location: BrowseLocation, absolute: string): { name: string; path: string }[] {
  const rel = path.relative(location.path, absolute);
  const parts = rel ? rel.split(/[\\/]+/).filter(Boolean) : [];
  const crumbs = [{ name: COMPUTER_NAME, path: '' }, { name: location.name, path: location.path }];
  let current = location.path;
  for (const name of parts) {
    current = path.join(current, name);
    crumbs.push({ name, path: current });
  }
  return crumbs;
}

/** Destino de atalho do Drive: pasta <unidade>\.shortcut-targets-by-id\<id>\<nome>. */
export interface ShortcutTarget { id: string; name: string; path: string }

/** Pasta mostrada na navegação a partir de um atalho do Drive. */
export interface ShortcutFolder { name: string; path: string; targetId: string }

/**
 * Liga cada atalho "X.lnk" às pastas "X" de .shortcut-targets-by-id. Com dois destinos de mesmo nome aparecem os dois,
 * com o identificador no nome; sem destino (atalho de arquivo ou destino não sincronizado), o atalho não aparece.
 */
export function driveShortcuts(lnkNames: readonly string[], targets: readonly ShortcutTarget[]): ShortcutFolder[] {
  const out: ShortcutFolder[] = [];
  for (const lnk of lnkNames) {
    const m = /^(.+)\.lnk$/i.exec(lnk);
    if (!m) continue;
    const matches = targets.filter((t) => t.name === m[1]);
    for (const t of matches) out.push({ name: matches.length > 1 ? `${t.name} (${t.id})` : t.name, path: t.path, targetId: t.id });
  }
  return out;
}
