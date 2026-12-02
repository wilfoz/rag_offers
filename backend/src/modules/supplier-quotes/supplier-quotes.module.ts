import { Module } from '@nestjs/common';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { ProjectPageModule } from '../project-page/project-page.module.js';
import { NORMALIZATION_REPOSITORY, QUOTE_REPOSITORY } from './application/ports.js';
import { SupplierQuotes } from './application/supplier-quotes.use-case.js';
import { PgNormalizationRepository, PgQuoteRepository } from './infrastructure/pg-quotes.repository.js';
import { QuotesController } from './presentation/quotes.controller.js';

@Module({
  imports: [QueueModule, ModelGatewayModule, ProjectPageModule],
  controllers: [QuotesController],
  providers: [
    { provide: QUOTE_REPOSITORY, useClass: PgQuoteRepository },
    { provide: NORMALIZATION_REPOSITORY, useClass: PgNormalizationRepository },
    SupplierQuotes,
  ],
  exports: [SupplierQuotes],
})
export class SupplierQuotesModule {}
