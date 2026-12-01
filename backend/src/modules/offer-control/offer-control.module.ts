import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { ImportOfferControl } from './application/import-offer-control.use-case.js';
import { OfferControlQueries } from './application/offer-control-queries.js';
import { OFFER_CONTROL_FILES, OFFER_CONTROL_READER, OFFER_CONTROL_REPOSITORY } from './application/ports.js';
import { FsOfferControlFiles } from './infrastructure/fs-offer-control-files.js';
import { SpreadsheetOfferControlReader } from './infrastructure/offer-control-workbook-reader.js';
import { PgOfferControlRepository } from './infrastructure/pg-offer-control.repository.js';
import { OfferControlController, OpportunityOfferControlController } from './presentation/offer-control.controller.js';

@Module({
  imports: [InventoryModule],
  controllers: [OfferControlController, OpportunityOfferControlController],
  providers: [
    { provide: OFFER_CONTROL_REPOSITORY, useClass: PgOfferControlRepository },
    { provide: OFFER_CONTROL_READER, useClass: SpreadsheetOfferControlReader },
    { provide: OFFER_CONTROL_FILES, useClass: FsOfferControlFiles },
    ImportOfferControl, OfferControlQueries,
  ],
  exports: [OfferControlQueries],
})
export class OfferControlModule {}
