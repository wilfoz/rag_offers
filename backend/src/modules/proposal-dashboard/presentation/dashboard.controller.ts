import { Controller, Get, Param, Query } from '@nestjs/common';
import { DashboardQueries } from '../application/dashboard.queries.js';

@Controller('opportunities/:id/dashboard')
export class DashboardController {
  constructor(private readonly queries: DashboardQueries) {}

  /** Indicadores do projeto e de cada linha, com a origem de cada um. */
  @Get()
  get(@Param('id') id: string, @Query('scope') scope = '') {
    return this.queries.get(id, scope);
  }
}
