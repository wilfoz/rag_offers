import { Inject, Injectable } from '@nestjs/common';
import { UNIT_OF_WORK, type UnitOfWork } from '../../../shared/application/unit-of-work.port.js';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import type { RootFolder } from '../domain/entities.js';
import { purgeRefusal } from '../domain/root-folder-removal.js';
import { ROOT_FOLDER_REPOSITORY, type RootFolderRepository } from './ports.js';
import { analysisTaskKey, inventoryTaskKey } from './task-types.js';

/**
 * Remoção de pasta raiz (add-root-folder-management). Remover desativa e guarda os dados; apagar os dados só vale para
 * pasta removida, com o nome dela digitado. Em nenhum caso os arquivos originais são tocados.
 */
@Injectable()
export class RootFolderRemoval {
  constructor(
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  /** Remove (desativa) a pasta: ela e as oportunidades saem das listas; inventário e análises pendentes são cancelados. */
  async remove(id: string): Promise<{ rootFolder: RootFolder; cancelledTasks: number }> {
    const root = await this.find(id);
    const cancelledTasks = await this.uow.run(async (tx) => {
      const { fileIds } = await this.rootFolders.deactivate(root.id, tx);
      return this.queue.cancelPending([inventoryTaskKey(root.id), ...fileIds.map(analysisTaskKey)], tx);
    });
    return { rootFolder: (await this.rootFolders.get(root.id))!, cancelledTasks };
  }

  /** Apaga a pasta removida e todos os dados gerados para ela. */
  async purge(id: string, typedName: string): Promise<{ rootFolderId: string; name: string; files: number }> {
    const root = await this.find(id);
    const refusal = purgeRefusal(root, typedName);
    if (refusal) throw new InvalidInputError(refusal);
    const { fileIds } = await this.uow.run(async (tx) => {
      const r = await this.rootFolders.purge(root.id, tx);
      await this.queue.cancelPending([inventoryTaskKey(root.id), ...r.fileIds.map(analysisTaskKey)], tx);
      return r;
    });
    return { rootFolderId: root.id, name: root.name, files: fileIds.length };
  }

  private async find(id: string): Promise<RootFolder> {
    const root = /^\d+$/.test(id) ? await this.rootFolders.get(id) : null;
    if (!root) throw new NotFoundError(`Pasta ${id} não encontrada`);
    return root;
  }
}
