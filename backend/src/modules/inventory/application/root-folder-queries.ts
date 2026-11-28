import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { summarizeTask } from '../../../shared/queue/domain/task.js';
import { INVENTORY_REPOSITORY, ROOT_FOLDER_REPOSITORY, type InventoryRepository, type RootFolderRepository } from './ports.js';
import { inventoryTaskKey } from './task-types.js';

@Injectable()
export class RootFolderQueries {
  constructor(
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(INVENTORY_REPOSITORY) private readonly inventories: InventoryRepository,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  /** Pastas registradas com o último inventário concluído e a última tarefa de inventário. */
  async list() {
    const folders = await this.rootFolders.list();
    return Promise.all(folders.map(async (f) => {
      const task = await this.queue.lastByKey(inventoryTaskKey(f.id));
      return { ...f, lastTask: task ? summarizeTask(task) : null };
    }));
  }

  async history(rootFolderId: string) {
    if (!/^\d+$/.test(rootFolderId) || !(await this.rootFolders.get(rootFolderId))) throw new NotFoundError(`Pasta ${rootFolderId} não encontrada`);
    return this.inventories.history(rootFolderId);
  }
}
