import { Module } from '@nestjs/common';
import { CostExtractionModule } from './modules/cost-extraction/cost-extraction.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { RfpAnalysisModule } from './modules/rfp-analysis/rfp-analysis.module.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { QueueModule } from './shared/queue/queue.module.js';

@Module({ imports: [DatabaseModule, QueueModule, InventoryModule, CostExtractionModule, DocumentsModule, RfpAnalysisModule] })
export class WorkerModule {}
