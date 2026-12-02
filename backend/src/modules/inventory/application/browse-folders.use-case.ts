import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { breadcrumb, isBrowsableFolder, isInside, overlapReason, resolveBrowsePath, rootOverlap, samePath } from '../domain/folder-browse.js';
import { BROWSE_ROOT, FOLDER_LISTER, ROOT_FOLDER_REPOSITORY, type FolderLister, type RootFolderRepository } from './ports.js';

/** Subpastas de uma pasta dentro da raiz de navegação, com as já registradas como pasta raiz marcadas. Só leitura. */
@Injectable()
export class BrowseFolders {
  constructor(
    @Inject(BROWSE_ROOT) private readonly root: string,
    @Inject(FOLDER_LISTER) private readonly lister: FolderLister,
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
  ) {}

  async execute(relative: string) {
    const target = resolveBrowsePath(this.root, relative);
    if (!target) throw new InvalidInputError('Caminho fora da pasta de propostas: use uma subpasta, sem ".."');
    const real = await this.lister.realPath(target.absolute);
    if (real === null) throw new NotFoundError(`A pasta "${target.relative || path.basename(this.root)}" não existe ou não pode ser lida`);
    // Link simbólico que aponta para fora da raiz também é recusado.
    const realRoot = (await this.lister.realPath(this.root)) ?? this.root;
    if (!isInside(realRoot, real)) throw new InvalidInputError('Caminho fora da pasta de propostas');
    const [names, registered] = await Promise.all([this.lister.subfolders(target.absolute), this.rootFolders.list()]);
    const isRegistered = (abs: string) => registered.some((r) => samePath(r.path, abs));
    const paths = registered.map((r) => r.path);
    const overlap = rootOverlap(target.absolute, paths);
    return {
      root: path.resolve(this.root),
      path: target.relative,
      absolutePath: target.absolute,
      registered: isRegistered(target.absolute),
      /** Motivo pelo qual a pasta aberta não pode ser registrada (aninhada com uma pasta registrada), ou null. */
      blocked: overlap ? overlapReason(target.absolute, overlap) : null,
      breadcrumb: breadcrumb(path.basename(path.resolve(this.root)) || this.root, target.relative),
      folders: names.filter(isBrowsableFolder).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })).map((name) => {
        const absolutePath = path.join(target.absolute, name);
        return {
          name, path: target.relative ? `${target.relative}/${name}` : name, absolutePath, registered: isRegistered(absolutePath),
          containsRegistered: rootOverlap(absolutePath, paths)?.kind === 'contains',
        };
      }),
    };
  }
}
