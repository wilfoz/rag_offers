import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { summarizeTask, type TaskSummary } from '../../../shared/queue/domain/task.js';
import type { RootFolder } from '../domain/entities.js';
import { locationOf, normalizeFolderPath } from '../domain/browse-locations.js';
import { overlapReason, rootOverlap, samePath, systemFolderReason } from '../domain/folder-browse.js';
import { inventoryRefusal, isRemoved } from '../domain/root-folder-removal.js';
import { browseLocations } from './browse-folders.use-case.js';
import {
  BROWSE_ROOTS, FOLDER_LISTER, FOLDER_PROBE, ROOT_FOLDER_REPOSITORY, SYSTEM_FOLDERS, type FolderLister, type FolderProbe, type RootFolderRepository,
  type SystemFolders,
} from './ports.js';
import { INVENTORY_TASK, inventoryTaskKey } from './task-types.js';

/**
 * Registra uma pasta raiz (somente leitura) e põe o inventário na fila. A pasta é só lida: o sistema não cria,
 * altera nem apaga nada nela. Se já estava registrada, apenas inicia um novo inventário; se estava removida, reativa
 * (add-root-folder-management) e o inventário reaproveita as análises dos arquivos que não mudaram.
 */
@Injectable()
export class RegisterRootFolder {
  constructor(
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(FOLDER_PROBE) private readonly probe: FolderProbe,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    @Inject(BROWSE_ROOTS) private readonly roots: readonly string[],
    @Inject(FOLDER_LISTER) private readonly lister: FolderLister,
    @Inject(SYSTEM_FOLDERS) private readonly system: SystemFolders,
  ) {}

  async execute(rawPath: string): Promise<{ rootFolder: RootFolder; task: TaskSummary; alreadyRegistered: boolean; reactivated: boolean }> {
    if (!rawPath.trim()) throw new InvalidInputError('Informe o caminho da pasta.');
    if (!path.isAbsolute(rawPath.trim())) throw new InvalidInputError(`O caminho "${rawPath.trim()}" não é absoluto.`);
    // Caminho real como o usuário o vê, sem separador no fim (exceto na raiz da unidade).
    const folderPath = normalizeFolderPath(rawPath);
    const reason = await this.probe.refusalReason(folderPath);
    if (reason) throw new InvalidInputError(reason);
    if (!locationOf(await browseLocations(this.roots, this.lister), folderPath)) {
      throw new InvalidInputError(`A pasta "${folderPath}" fica fora dos locais de navegação.`);
    }
    const system = systemFolderReason(folderPath, this.system);
    if (system) throw new InvalidInputError(system);
    const all = await this.rootFolders.list();
    // A mesma pasta, mesmo escrita com outra caixa no Windows, é a pasta raiz já registrada.
    const same = all.find((r) => samePath(r.path, folderPath));
    // Pasta que contém uma pasta raiz ativa, ou que está dentro de uma, duplicaria o inventário. Removidas não contam.
    const overlap = rootOverlap(folderPath, all.filter((r) => !isRemoved(r) && r !== same).map((r) => r.path));
    if (overlap) throw new InvalidInputError(overlapReason(folderPath, overlap));
    if (same) {
      const reactivated = isRemoved(same);
      if (reactivated) await this.rootFolders.reactivate(same.id);
      const rootFolder = reactivated ? { ...same, removedAt: null } : same;
      return { rootFolder, task: (await this.enqueueInventory(rootFolder.id)).task, alreadyRegistered: true, reactivated };
    }
    const { rootFolder, created } = await this.rootFolders.insertIfAbsent({
      path: folderPath, name: path.basename(folderPath), readOnly: !(await this.probe.isWritable(folderPath)),
    });
    const { task } = await this.enqueueInventory(rootFolder.id);
    return { rootFolder, task, alreadyRegistered: !created, reactivated: false };
  }

  /** Põe um inventário na fila; se já houver um pendente ou em execução para a pasta, devolve esse. Pasta removida é recusada. */
  async enqueueInventory(rootFolderId: string): Promise<{ task: TaskSummary; created: boolean }> {
    const root = /^\d+$/.test(rootFolderId) ? await this.rootFolders.get(rootFolderId) : null;
    if (!root) throw new NotFoundError(`Pasta ${rootFolderId} não encontrada`);
    const refusal = inventoryRefusal(root);
    if (refusal) throw new InvalidInputError(refusal);
    const { task, created } = await this.queue.enqueue(INVENTORY_TASK, { rootFolderId }, { key: inventoryTaskKey(rootFolderId), maxAttempts: 2 });
    return { task: summarizeTask(task), created };
  }
}
