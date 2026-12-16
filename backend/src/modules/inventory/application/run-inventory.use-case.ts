import path from 'node:path';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { UNIT_OF_WORK, type UnitOfWork } from '../../../shared/application/unit-of-work.port.js';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import type { RootFolder } from '../domain/entities.js';
import { inventoryRefusal } from '../domain/root-folder-removal.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { initialAnalysisStatus, parseFilePath } from '../domain/file-path.js';
import { contentUnchanged, diffFiles, needsHash, type ScanError, type ScannedFile } from '../domain/inventory-diff.js';
import { isSystemFolder, parseOpportunityFolder } from '../domain/opportunity-folder.js';
import {
  FILE_HASHER, FILE_REPOSITORY, FILE_SCANNER, INVENTORY_REPOSITORY, OPPORTUNITY_REPOSITORY, ROOT_FOLDER_REPOSITORY,
  type FileHasher, type FileRepository, type FileScanner, type InventoryChange, type InventoryCounts, type InventoryRepository,
  type OpportunityRepository, type RootFolderRepository,
} from './ports.js';
import { ANALYZE_FILE_TASK, analysisTaskKey } from './task-types.js';

export interface InventoryResult extends InventoryCounts { inventoryId: string }

interface Tally { added: number; changed: number; unchanged: number; removed: number; queued: number }

/**
 * Inventário de uma pasta raiz: reconhece as oportunidades, varre os arquivos, marca novos, alterados,
 * inalterados e removidos e encaminha para análise só os novos e os alterados. Nunca escreve na pasta de origem.
 */
@Injectable()
export class RunInventory {
  private readonly log = new Logger('Inventory');

  constructor(
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(INVENTORY_REPOSITORY) private readonly inventories: InventoryRepository,
    @Inject(OPPORTUNITY_REPOSITORY) private readonly opportunities: OpportunityRepository,
    @Inject(FILE_REPOSITORY) private readonly files: FileRepository,
    @Inject(FILE_SCANNER) private readonly scanner: FileScanner,
    @Inject(FILE_HASHER) private readonly hasher: FileHasher,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  async execute(rootFolderId: string, taskId: string | null = null): Promise<InventoryResult> {
    const root = await this.rootFolders.get(rootFolderId);
    if (!root) throw new NotFoundError(`Pasta raiz ${rootFolderId} não registrada`);
    const refusal = inventoryRefusal(root);
    if (refusal) throw new InvalidInputError(refusal);
    const inventoryId = await this.inventories.start(root.id, taskId);
    try {
      const counts = await this.inventory(root, inventoryId);
      // Pasta removida durante o inventário: a remoção vale e o resultado não é gravado.
      if (!(await this.uow.run((tx) => this.rootFolders.lockActive(root.id, tx)))) throw new RootFolderRemovedError(root.name);
      await this.inventories.complete(inventoryId, counts);
      this.log.log(`inventário ${inventoryId}: ${counts.files} arquivos, ${counts.added} novos, ${counts.changed} alterados, `
        + `${counts.removed} removidos, ${counts.queued} encaminhados`);
      return { inventoryId, ...counts };
    } catch (e) {
      await this.inventories.fail(inventoryId, (e as Error).message);
      // O inventário pode ter trazido de volta oportunidades da pasta removida e posto análises na fila: desfaz.
      if (e instanceof RootFolderRemovedError) {
        await this.uow.run(async (tx) => {
          const { fileIds } = await this.rootFolders.deactivate(root.id, tx);
          await this.queue.cancelPending(fileIds.map(analysisTaskKey), tx);
        });
      }
      throw e;
    }
  }

  private async inventory(root: RootFolder, inventoryId: string): Promise<InventoryCounts> {
    const { id: rootFolderId, path: rootPath } = root;
    let folders: string[];
    try {
      folders = (await this.scanner.listFolders(rootPath)).filter((n) => !isSystemFolder(n)).sort();
    } catch (e) {
      throw new Error(`Não foi possível ler a pasta raiz ${rootPath}: ${(e as NodeJS.ErrnoException).code ?? e}`);
    }
    const present: { id: string; folder: string }[] = [];
    for (const folder of folders) present.push(await this.opportunities.upsert(rootFolderId, folder, parseOpportunityFolder(folder)));
    const gone = await this.opportunities.markRemovedExcept(rootFolderId, folders);

    const total: Tally = { added: 0, changed: 0, unchanged: 0, removed: 0, queued: 0 };
    const add = (t: Tally) => { for (const k of Object.keys(total) as (keyof Tally)[]) total[k] += t[k]; };
    const errors: ScanError[] = [];
    let fileCount = 0;
    for (const o of present) {
      const dir = path.join(rootPath, o.folder);
      const scan = await this.scanner.scan(dir);
      fileCount += scan.files.length;
      errors.push(...scan.errors.map((e) => ({ path: e.path ? `${o.folder}/${e.path}` : o.folder, error: e.error })));
      add(await this.compareOpportunity(root, inventoryId, o.id, dir, scan.files, scan.errors));
    }
    // Oportunidade cuja pasta sumiu: os seus arquivos são dados como removidos.
    for (const o of gone) add(await this.compareOpportunity(root, inventoryId, o.id, '', [], []));

    const byStatus = await this.files.countByAnalysisStatus(rootFolderId);
    return { opportunities: present.length, files: fileCount, ...total, outOfScope: byStatus.out_of_scope, cloudOnly: byStatus.cloud_only, errors };
  }

  /** Compara o que foi visto com o que o inventário conhece e grava o resultado numa transação. */
  private async compareOpportunity(root: RootFolder, inventoryId: string, opportunityId: string, dir: string, seen: ScannedFile[], errors: ScanError[]): Promise<Tally> {
    const diff = diffFiles(await this.files.known(opportunityId), seen, errors);
    const change: InventoryChange = {
      inventoryId, opportunityId,
      added: diff.added.map((s) => { const info = parseFilePath(s.path); return { ...s, info, analysisStatus: initialAnalysisStatus(info.extension) }; }),
      unchangedIds: diff.unchanged.map((k) => k.id),
      confirmed: diff.restored.map(({ known, seen: s }) => ({ id: known.id, modifiedAt: s.modifiedAt, hash: known.hash })),
      changed: [],
      removedIds: diff.removed.map((k) => k.id),
    };
    // Tamanho ou data mudaram: o hash confirma se o conteúdo mudou (nunca para arquivos só na nuvem).
    for (const { known, seen: s } of diff.toVerify) {
      const hash = needsHash(known) ? await this.hasher.sha256(path.join(dir, s.path)) : null;
      if (contentUnchanged(known, hash)) change.confirmed.push({ id: known.id, modifiedAt: s.modifiedAt, hash });
      else change.changed.push({ known, seen: s, hash });
    }
    return this.uow.run(async (tx) => {
      // Trava a pasta contra uma remoção simultânea; removida, o inventário para aqui.
      if (!(await this.rootFolders.lockActive(root.id, tx))) throw new RootFolderRemovedError(root.name);
      const { toAnalyze } = await this.files.applyInventoryChange(change, tx);
      if (change.removedIds.length) await this.queue.cancelPending(change.removedIds.map(analysisTaskKey), tx);
      const queued = await this.queue.enqueueMany(ANALYZE_FILE_TASK, toAnalyze.map((id) => ({ payload: { fileId: id }, key: analysisTaskKey(id) })), tx);
      return {
        added: change.added.length, changed: change.changed.length, unchanged: change.unchangedIds.length + change.confirmed.length,
        removed: change.removedIds.length, queued,
      };
    });
  }
}

/** A pasta foi removida enquanto o inventário rodava: o inventário falha e a remoção prevalece. */
export class RootFolderRemovedError extends InvalidInputError {
  constructor(name: string) { super(`A pasta "${name}" foi removida durante o inventário; o resultado não foi gravado.`); this.name = 'RootFolderRemovedError'; }
}
