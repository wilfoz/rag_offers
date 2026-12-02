import { Module } from '@nestjs/common';
import { CostExtractionModule } from './modules/cost-extraction/cost-extraction.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { ProjectPageModule } from './modules/project-page/project-page.module.js';
import { OpportunityFormsModule } from './modules/opportunity-forms/opportunity-forms.module.js';
import { SupplierQuotesModule } from './modules/supplier-quotes/supplier-quotes.module.js';
import { ProposalAssemblyModule } from './modules/proposal-assembly/proposal-assembly.module.js';
import { RfpAnalysisModule } from './modules/rfp-analysis/rfp-analysis.module.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { QueueModule } from './shared/queue/queue.module.js';

@Module({ imports: [DatabaseModule, QueueModule, InventoryModule, CostExtractionModule, DocumentsModule, RfpAnalysisModule, ProjectPageModule, ProposalAssemblyModule, OpportunityFormsModule, SupplierQuotesModule] })
export class WorkerModule {}
