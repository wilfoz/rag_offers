import { Module } from '@nestjs/common';
import { DashboardQueries } from './application/dashboard.queries.js';
import { DASHBOARD_SOURCE_READER } from './application/ports.js';
import { PgDashboardSourceReader } from './infrastructure/pg-dashboard-source.reader.js';
import { DashboardController } from './presentation/dashboard.controller.js';

@Module({
  controllers: [DashboardController],
  providers: [{ provide: DASHBOARD_SOURCE_READER, useClass: PgDashboardSourceReader }, DashboardQueries],
})
export class ProposalDashboardModule {}
