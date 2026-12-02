import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { CostExtractionModule } from './modules/cost-extraction/cost-extraction.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { KnowledgeSearchModule } from './modules/knowledge-search/knowledge-search.module.js';
import { ModelGatewayModule } from './modules/model-gateway/model-gateway.module.js';
import { OfferControlModule } from './modules/offer-control/offer-control.module.js';
import { RfpAnalysisModule } from './modules/rfp-analysis/rfp-analysis.module.js';
import { ClimateModule } from './modules/climate/climate.module.js';
import { ProjectPageModule } from './modules/project-page/project-page.module.js';
import { ProposalDashboardModule } from './modules/proposal-dashboard/proposal-dashboard.module.js';
import { ProposalAssemblyModule } from './modules/proposal-assembly/proposal-assembly.module.js';
import { OpportunityFormsModule } from './modules/opportunity-forms/opportunity-forms.module.js';
import { SupplierQuotesModule } from './modules/supplier-quotes/supplier-quotes.module.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { QueueModule } from './shared/queue/queue.module.js';

@Module({
  imports: [DatabaseModule, QueueModule, InventoryModule, CostExtractionModule, OfferControlModule, ModelGatewayModule, DocumentsModule, KnowledgeSearchModule, RfpAnalysisModule, ClimateModule, ProjectPageModule, ProposalDashboardModule, ProposalAssemblyModule, OpportunityFormsModule, SupplierQuotesModule],
  controllers: [HealthController],
})
export class AppModule {}
