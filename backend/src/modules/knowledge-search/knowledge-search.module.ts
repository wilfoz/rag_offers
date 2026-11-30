import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { AskQuestion } from './application/ask-question.use-case.js';
import { CompareProviders, OPPORTUNITY_LOOKUP } from './application/compare-providers.use-case.js';
import { PgOpportunityLookup } from './infrastructure/pg-opportunity.lookup.js';
import { PASSAGE_SEARCH, QUERY_LOG } from './application/ports.js';
import { PgPassageSearch } from './infrastructure/pg-passage.search.js';
import { PgQueryLog } from './infrastructure/pg-query.log.js';
import { KnowledgeController } from './presentation/knowledge.controller.js';

@Module({
  imports: [DocumentsModule, ModelGatewayModule],
  controllers: [KnowledgeController],
  providers: [{ provide: PASSAGE_SEARCH, useClass: PgPassageSearch }, { provide: QUERY_LOG, useClass: PgQueryLog },
    { provide: OPPORTUNITY_LOOKUP, useClass: PgOpportunityLookup }, AskQuestion, CompareProviders],
  exports: [AskQuestion, CompareProviders],
})
export class KnowledgeSearchModule {}
