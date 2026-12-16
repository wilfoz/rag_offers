import path from 'node:path';
import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { BrowseFolders } from './application/browse-folders.use-case.js';
import { CostTemplates } from './application/cost-templates.use-case.js';
import { OpportunityQueries } from './application/opportunity-queries.js';
import {
  BROWSE_ROOTS, COST_STUDY_SELECTION_REPOSITORY, COST_TEMPLATE_REPOSITORY, COST_TEMPLATE_SOURCE, FILE_HASHER, FOLDER_LISTER, FILE_REPOSITORY,
  FILE_SCANNER, FOLDER_PROBE, INVENTORY_REPOSITORY, OPPORTUNITY_REPOSITORY, PROPOSAL_DOCUMENT_REPOSITORY, PROPOSAL_DOCUMENT_SETTINGS,
  ROOT_FOLDER_REPOSITORY, SYSTEM_FOLDERS,
} from './application/ports.js';
import { ProposalDocuments } from './application/proposal-documents.use-case.js';
import { RegisterRootFolder } from './application/register-root-folder.use-case.js';
import { RootFolderQueries } from './application/root-folder-queries.js';
import { RootFolderRemoval } from './application/root-folder-removal.use-case.js';
import { RunInventory } from './application/run-inventory.use-case.js';
import { SelectCostStudy } from './application/select-cost-study.use-case.js';
import { FsCostTemplateSource, FsFileHasher, FsFileScanner, FsFolderLister, FsFolderProbe } from './infrastructure/fs-adapters.js';
import { PgCostStudySelectionRepository, PgFileRepository, PgOpportunityRepository } from './infrastructure/pg-opportunity.repository.js';
import { PgCostTemplateRepository, PgProposalDocumentRepository } from './infrastructure/pg-proposal-document.repository.js';
import { PgInventoryRepository, PgRootFolderRepository } from './infrastructure/pg-root-folder.repository.js';
import { FilesController, OpportunitiesController } from './presentation/opportunities.controller.js';
import { CostTemplatesController, ProposalDocumentsController } from './presentation/proposal-documents.controller.js';
import { FoldersController, RootFoldersController } from './presentation/root-folders.controller.js';

@Module({
  imports: [QueueModule],
  controllers: [RootFoldersController, FoldersController, OpportunitiesController, FilesController, ProposalDocumentsController, CostTemplatesController],
  providers: [
    { provide: ROOT_FOLDER_REPOSITORY, useClass: PgRootFolderRepository },
    { provide: INVENTORY_REPOSITORY, useClass: PgInventoryRepository },
    { provide: OPPORTUNITY_REPOSITORY, useClass: PgOpportunityRepository },
    { provide: FILE_REPOSITORY, useClass: PgFileRepository },
    { provide: COST_STUDY_SELECTION_REPOSITORY, useClass: PgCostStudySelectionRepository },
    { provide: PROPOSAL_DOCUMENT_REPOSITORY, useClass: PgProposalDocumentRepository },
    { provide: COST_TEMPLATE_REPOSITORY, useClass: PgCostTemplateRepository },
    { provide: COST_TEMPLATE_SOURCE, inject: [APP_CONFIG], useFactory: (c: AppConfig) => new FsCostTemplateSource(path.join(c.templatesDir, 'planilhas')) },
    // Tempo máximo, por pedido, para conferir o conteúdo dos arquivos anexados; o restante é conferido pela análise.
    { provide: PROPOSAL_DOCUMENT_SETTINGS, useValue: { hashBudgetMs: 20_000 } },
    { provide: FILE_SCANNER, useClass: FsFileScanner },
    { provide: FILE_HASHER, useClass: FsFileHasher },
    { provide: FOLDER_PROBE, useClass: FsFolderProbe },
    { provide: FOLDER_LISTER, useClass: FsFolderLister },
    { provide: BROWSE_ROOTS, inject: [APP_CONFIG], useFactory: (c: AppConfig) => c.browseRoots },
    { provide: SYSTEM_FOLDERS, inject: [APP_CONFIG], useFactory: (c: AppConfig) => ({ outputDir: c.outputDir, templatesDir: c.templatesDir }) },
    RegisterRootFolder, RootFolderQueries, RootFolderRemoval, BrowseFolders, RunInventory, OpportunityQueries, SelectCostStudy,
    ProposalDocuments, CostTemplates,
  ],
  exports: [RunInventory, OpportunityQueries, ROOT_FOLDER_REPOSITORY],
})
export class InventoryModule {}
