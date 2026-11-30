import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { DeliveryComparison } from '../application/delivery-comparison.use-case.js';
import { GenerateRfpAnalysis } from '../application/generate-rfp-analysis.use-case.js';
import { RfpAnalysisQueries } from '../application/rfp-analysis-queries.js';

@Controller()
export class RfpAnalysisController {
  constructor(private readonly generate: GenerateRfpAnalysis, private readonly queries: RfpAnalysisQueries, private readonly deliveries: DeliveryComparison) {}

  /** Escopos com documentos do cliente (lotes, nos estudos de leilão). */
  @Get('opportunities/:id/rfp-analysis/scopes')
  scopes(@Param('id') id: string) {
    return this.queries.scopes(id);
  }

  /** Documentos do cliente vigentes do escopo, com a seleção padrão marcada. */
  @Get('opportunities/:id/rfp-analysis/documents')
  documents(@Param('id') id: string, @Query('scope') scope = '') {
    return this.generate.candidates(id, scope);
  }

  @Post('opportunities/:id/rfp-analysis')
  request(@Param('id') id: string, @Body() body: { scope?: string; documentIds?: string[] }) {
    return this.generate.request(id, body?.scope ?? '', Array.isArray(body?.documentIds) ? body.documentIds.map(String) : undefined);
  }

  @Get('opportunities/:id/rfp-analysis')
  latest(@Param('id') id: string, @Query('scope') scope = '') {
    return this.queries.latest(id, scope);
  }

  @Put('rfp-requirements/:id/compliance')
  confirm(@Param('id') id: string, @Body() body: { compliance?: string; note?: string | null }) {
    return this.queries.confirm(id, body ?? {});
  }

  @Post('rfp-analyses/:id/export')
  @HttpCode(200)
  export(@Param('id') id: string) {
    return this.queries.export(id);
  }

  @Get('opportunities/:id/deliveries')
  list(@Param('id') id: string, @Query('scope') scope = '') {
    return this.deliveries.deliveries(id, scope);
  }

  @Get('opportunities/:id/delivery-comparison')
  compare(@Param('id') id: string, @Query('scope') scope = '', @Query('from') from = '', @Query('to') to = '') {
    return this.deliveries.compare(id, scope, from, to);
  }

  @Post('opportunities/:id/delivery-comparison/effects')
  effects(@Param('id') id: string, @Body() body: { scope?: string; from?: string; to?: string }) {
    return this.deliveries.requestEffects(id, body?.scope ?? '', body?.from ?? '', body?.to ?? '');
  }
}
