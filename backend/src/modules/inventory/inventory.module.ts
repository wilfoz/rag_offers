import { Module } from '@nestjs/common';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { OpportunityQueries } from './application/opportunity-queries.js';
import {
  COST_STUDY_SELECTION_REPOSITORY, FILE_HASHER, FILE_REPOSITORY, FILE_SCANNER, FOLDER_PROBE, INVENTORY_REPOSITORY,
  OPPORTUNITY_REPOSITORY, ROOT_FOLDER_REPOSITORY,
} from './application/ports.js';
import { RegisterRootFolder } from './application/register-root-folder.use-case.js';
import { RootFolderQueries } from './application/root-folder-queries.js';
import { RunInventory } from './application/run-inventory.use-case.js';
import { SelectCostStudy } from './application/select-cost-study.use-case.js';
import { FsFileHasher, FsFileScanner, FsFolderProbe } from './infrastructure/fs-adapters.js';
import { PgCostStudySelectionRepository, PgFileRepository, PgOpportunityRepository } from './infrastructure/pg-opportunity.repository.js';
import { PgInventoryRepository, PgRootFolderRepository } from './infrastructure/pg-root-folder.repository.js';
import { FilesController, OpportunitiesController } from './presentation/opportunities.controller.js';
import { RootFoldersController } from './presentation/root-folders.controller.js';

@Module({
  imports: [QueueModule],
  controllers: [RootFoldersController, OpportunitiesController, FilesController],
  providers: [
    { provide: ROOT_FOLDER_REPOSITORY, useClass: PgRootFolderRepository },
    { provide: INVENTORY_REPOSITORY, useClass: PgInventoryRepository },
    { provide: OPPORTUNITY_REPOSITORY, useClass: PgOpportunityRepository },
    { provide: FILE_REPOSITORY, useClass: PgFileRepository },
    { provide: COST_STUDY_SELECTION_REPOSITORY, useClass: PgCostStudySelectionRepository },
    { provide: FILE_SCANNER, useClass: FsFileScanner },
    { provide: FILE_HASHER, useClass: FsFileHasher },
    { provide: FOLDER_PROBE, useClass: FsFolderProbe },
    RegisterRootFolder, RootFolderQueries, RunInventory, OpportunityQueries, SelectCostStudy,
  ],
  exports: [RunInventory, OpportunityQueries, ROOT_FOLDER_REPOSITORY],
})
export class InventoryModule {}
