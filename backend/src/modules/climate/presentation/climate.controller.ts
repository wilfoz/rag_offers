import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ClimateHistory } from '../application/climate-history.use-case.js';

@Controller()
export class ClimateController {
  constructor(private readonly climate: ClimateHistory) {}

  /** Traçados candidatos e escolhidos, histórico gravado, meses críticos, comparação com a Precip e comentário. */
  @Get('opportunities/:id/climate')
  view(@Param('id') id: string, @Query('scope') scope = '') {
    return this.climate.view(id, scope);
  }

  /** Confirma os traçados usados no clima. */
  @Put('opportunities/:id/climate/routes')
  routes(@Param('id') id: string, @Body() body: { scope?: string; documentIds?: unknown }) {
    return this.climate.setRoutes(id, body?.scope ?? '', body?.documentIds);
  }

  /** Consulta a fonte de clima para os pontos ainda sem histórico gravado. */
  @Post('opportunities/:id/climate')
  @HttpCode(200)
  refresh(@Param('id') id: string, @Body() body: { scope?: string }) {
    return this.climate.refresh(id, body?.scope ?? '');
  }
}
