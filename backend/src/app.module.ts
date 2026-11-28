import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { CostExtractionModule } from './modules/cost-extraction/cost-extraction.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { OfferControlModule } from './modules/offer-control/offer-control.module.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { QueueModule } from './shared/queue/queue.module.js';

@Module({
  imports: [DatabaseModule, QueueModule, InventoryModule, CostExtractionModule, OfferControlModule],
  controllers: [HealthController],
})
export class AppModule {}
