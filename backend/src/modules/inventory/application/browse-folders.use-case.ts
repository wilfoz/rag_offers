import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import {
  breadcrumb, COMPUTER_NAME, driveShortcuts, locationOf, resolveBrowsePath, toLocation, type BrowseLocation,
} from '../domain/browse-locations.js';
import { isBrowsableFolder, overlapReason, rootOverlap, samePath, systemFolderReason } from '../domain/folder-browse.js';
import { isRemoved } from '../domain/root-folder-removal.js';
import {
  BROWSE_ROOTS, FOLDER_LISTER, ROOT_FOLDER_REPOSITORY, SYSTEM_FOLDERS, type FolderLister, type RootFolderRepository, type SystemFolders,
} from './ports.js';

/** Locais de partida: os de BROWSE_ROOTS ou, sem eles, as unidades do computador que existem agora. */
export async function browseLocations(roots: readonly string[], lister: FolderLister): Promise<BrowseLocation[]> {
  return (roots.length ? roots : await lister.drives()).map(toLocation);
}

/**
 * Pastas do computador para registrar a pasta raiz (add-native-folder-browse): sem caminho, "Este computador" (os
 * locais); com caminho absoluto dentro de um local, as subpastas e os atalhos do Google Drive, com as pastas raiz
 * registradas e removidas marcadas. Só leitura.
 */
@Injectable()
export class BrowseFolders {
  constructor(
    @Inject(BROWSE_ROOTS) private readonly roots: readonly string[],
    @Inject(FOLDER_LISTER) private readonly lister: FolderLister,
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(SYSTEM_FOLDERS) private readonly system: SystemFolders,
  ) {}

  async execute(rawPath: string | null | undefined) {
    const locations = await browseLocations(this.roots, this.lister);
    const rows = await this.rootFolders.list();
    // Só as pastas ativas contam como registradas; a removida aparece marcada, e registrá-la reativa.
    const active = rows.filter((r) => !isRemoved(r)).map((r) => r.path);
    const removed = rows.filter(isRemoved).map((r) => r.path);
    const mark = (p: string) => ({
      registered: active.some((r) => samePath(r, p)),
      removed: removed.some((r) => samePath(r, p)),
      containsRegistered: rootOverlap(p, active)?.kind === 'contains',
    });

    if (!rawPath?.trim()) {
      return {
        path: null, registered: false, removed: false, blocked: null,
        breadcrumb: [{ name: COMPUTER_NAME, path: '' }],
        folders: locations.map((l) => ({ name: l.name, path: l.path, shortcut: false, ...mark(l.path) })),
      };
    }

    const target = resolveBrowsePath(locations, rawPath);
    if (!target) throw new InvalidInputError('Caminho fora dos locais de navegação: use um caminho absoluto, sem ".."');
    const real = await this.lister.realPath(target.absolute);
    if (real === null) throw new NotFoundError(`A pasta "${target.absolute}" não existe ou não pode ser lida`);
    // Link que aponta para fora dos locais também é recusado.
    if (!locationOf(locations, real)) throw new InvalidInputError('Caminho fora dos locais de navegação');

    const { folders, links } = await this.lister.entries(target.absolute);
    const shortcuts = links.length
      ? driveShortcuts(links, await this.lister.shortcutTargets(path.parse(target.absolute).root))
        .filter((s) => locationOf(locations, s.path))
      : [];
    const overlap = rootOverlap(target.absolute, active);
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true });
    return {
      path: target.absolute,
      ...mark(target.absolute),
      /** Motivo pelo qual a pasta aberta não pode ser registrada, ou null. */
      blocked: overlap ? overlapReason(target.absolute, overlap) : systemFolderReason(target.absolute, this.system),
      breadcrumb: breadcrumb(target.location, target.absolute),
      folders: [
        ...folders.filter(isBrowsableFolder).map((name) => ({ name, path: path.join(target.absolute, name), shortcut: false })),
        ...shortcuts.filter((s) => !folders.includes(s.name)).map((s) => ({ name: s.name, path: s.path, shortcut: true })),
      ].sort(byName).map((f) => ({ ...f, ...mark(f.path) })),
    };
  }
}
