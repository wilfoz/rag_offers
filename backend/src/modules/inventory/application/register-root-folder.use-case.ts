import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { summarizeTask, type TaskSummary } from '../../../shared/queue/domain/task.js';
import type { RootFolder } from '../domain/entities.js';
import { overlapReason, rootOverlap } from '../domain/folder-browse.js';
import { FOLDER_PROBE, ROOT_FOLDER_REPOSITORY, type FolderProbe, type RootFolderRepository } from './ports.js';
import { INVENTORY_TASK, inventoryTaskKey } from './task-types.js';

/**
 * Registra uma pasta raiz (somente leitura) e põe o inventário na fila. A pasta é só lida: o sistema não cria,
 * altera nem apaga nada nela. Se já estava registrada, apenas inicia um novo inventário.
 */
@Injectable()
export class RegisterRootFolder {
  constructor(
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(FOLDER_PROBE) private readonly probe: FolderProbe,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  async execute(rawPath: string): Promise<{ rootFolder: RootFolder; task: TaskSummary; alreadyRegistered: boolean }> {
    const folderPath = rawPath.trim().replace(/[\/]+$/, '') || rawPath.trim();
    const reason = await this.probe.refusalReason(folderPath);
    if (reason) throw new InvalidInputError(reason);
    // Pasta que contém uma pasta raiz já registrada, ou que está dentro de uma, duplicaria o inventário.
    const overlap = rootOverlap(folderPath, (await this.rootFolders.list()).map((r) => r.path));
    if (overlap) throw new InvalidInputError(overlapReason(folderPath, overlap));
    const { rootFolder, created } = await this.rootFolders.insertIfAbsent({
      path: folderPath, name: path.basename(folderPath), readOnly: !(await this.probe.isWritable(folderPath)),
    });
    const { task } = await this.enqueueInventory(rootFolder.id);
    return { rootFolder, task, alreadyRegistered: !created };
  }

  /** Põe um inventário na fila; se já houver um pendente ou em execução para a pasta, devolve esse. */
  async enqueueInventory(rootFolderId: string): Promise<{ task: TaskSummary; created: boolean }> {
    if (!/^\d+$/.test(rootFolderId) || !(await this.rootFolders.get(rootFolderId))) throw new NotFoundError(`Pasta ${rootFolderId} não encontrada`);
    const { task, created } = await this.queue.enqueue(INVENTORY_TASK, { rootFolderId }, { key: inventoryTaskKey(rootFolderId), maxAttempts: 2 });
    return { task: summarizeTask(task), created };
  }
}
