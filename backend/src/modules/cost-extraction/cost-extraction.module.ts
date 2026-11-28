import { Module } from '@nestjs/common';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { GetExtractionReview } from './application/get-extraction-review.use-case.js';
import { EXTRACTION_REPOSITORY, FILE_STAT_READER, WORKBOOK_EXTRACTOR } from './application/ports.js';
import { RequestExtraction } from './application/request-extraction.use-case.js';
import { RunExtraction } from './application/run-extraction.use-case.js';
import { PgExtractionRepository } from './infrastructure/pg-extraction.repository.js';
import { FsFileStatReader, SpreadsheetWorkbookExtractor } from './infrastructure/workbook-adapters.js';
import { ExtractionController } from './presentation/extraction.controller.js';

@Module({
  imports: [QueueModule, InventoryModule],
  controllers: [ExtractionController],
  providers: [
    { provide: EXTRACTION_REPOSITORY, useClass: PgExtractionRepository },
    { provide: WORKBOOK_EXTRACTOR, useClass: SpreadsheetWorkbookExtractor },
    { provide: FILE_STAT_READER, useClass: FsFileStatReader },
    RequestExtraction, RunExtraction, GetExtractionReview,
  ],
  exports: [RunExtraction],
})
export class CostExtractionModule {}
