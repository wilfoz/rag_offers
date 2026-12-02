import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { BrowseFolders } from './application/browse-folders.use-case.js';
import { OpportunityQueries } from './application/opportunity-queries.js';
import {
  BROWSE_ROOT, COST_STUDY_SELECTION_REPOSITORY, FILE_HASHER, FOLDER_LISTER, FILE_REPOSITORY, FILE_SCANNER, FOLDER_PROBE, INVENTORY_REPOSITORY,
  OPPORTUNITY_REPOSITORY, ROOT_FOLDER_REPOSITORY,
} from './application/ports.js';
import { RegisterRootFolder } from './application/register-root-folder.use-case.js';
import { RootFolderQueries } from './application/root-folder-queries.js';
import { RunInventory } from './application/run-inventory.use-case.js';
import { SelectCostStudy } from './application/select-cost-study.use-case.js';
import { FsFileHasher, FsFileScanner, FsFolderLister, FsFolderProbe } from './infrastructure/fs-adapters.js';
import { PgCostStudySelectionRepository, PgFileRepository, PgOpportunityRepository } from './infrastructure/pg-opportunity.repository.js';
import { PgInventoryRepository, PgRootFolderRepository } from './infrastructure/pg-root-folder.repository.js';
import { FilesController, OpportunitiesController } from './presentation/opportunities.controller.js';
import { FoldersController, RootFoldersController } from './presentation/root-folders.controller.js';

@Module({
  imports: [QueueModule],
  controllers: [RootFoldersController, FoldersController, OpportunitiesController, FilesController],
  providers: [
    { provide: ROOT_FOLDER_REPOSITORY, useClass: PgRootFolderRepository },
    { provide: INVENTORY_REPOSITORY, useClass: PgInventoryRepository },
    { provide: OPPORTUNITY_REPOSITORY, useClass: PgOpportunityRepository },
    { provide: FILE_REPOSITORY, useClass: PgFileRepository },
    { provide: COST_STUDY_SELECTION_REPOSITORY, useClass: PgCostStudySelectionRepository },
    { provide: FILE_SCANNER, useClass: FsFileScanner },
    { provide: FILE_HASHER, useClass: FsFileHasher },
    { provide: FOLDER_PROBE, useClass: FsFolderProbe },
    { provide: FOLDER_LISTER, useClass: FsFolderLister },
    { provide: BROWSE_ROOT, useFactory: (c: AppConfig) => c.proposalsDir, inject: [APP_CONFIG] },
    RegisterRootFolder, RootFolderQueries, BrowseFolders, RunInventory, OpportunityQueries, SelectCostStudy,
  ],
  exports: [RunInventory, OpportunityQueries, ROOT_FOLDER_REPOSITORY],
})
export class InventoryModule {}
