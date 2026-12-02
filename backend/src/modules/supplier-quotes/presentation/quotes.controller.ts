import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { SupplierQuotes } from '../application/supplier-quotes.use-case.js';

@Controller()
export class QuotesController {
  constructor(private readonly quotes: SupplierQuotes) {}

  /** Cotações do escopo por categoria: arquivos, associações para confirmar, ranking por item e total por fornecedor. */
  @Get('opportunities/:id/quotes')
  view(@Param('id') id: string, @Query('scope') scope = '') {
    return this.quotes.view(id, scope);
  }

  /** Enfileira a extração das cotações vigentes (e a análise dos arquivos ainda sem texto). */
  @Post('opportunities/:id/quotes/extract')
  @HttpCode(202)
  extract(@Param('id') id: string, @Body() body: { scope?: string; category?: string }) {
    return this.quotes.requestExtraction(id, body?.scope ?? '', body?.category || undefined);
  }

  /** Enfileira a normalização dos itens de uma categoria. */
  @Post('opportunities/:id/quotes/normalize')
  @HttpCode(202)
  normalize(@Param('id') id: string, @Body() body: { scope?: string; category?: string }) {
    return this.quotes.requestNormalization(id, body?.scope ?? '', String(body?.category ?? ''));
  }

  /** Confirma ou recusa uma associação incerta. */
  @Put('quote-matches/:id')
  decide(@Param('id') id: string, @Body() body: { status?: string }) {
    return this.quotes.decide(id, String(body?.status ?? ''));
  }
}
