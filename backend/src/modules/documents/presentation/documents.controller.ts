import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { DocumentQueries } from '../application/document-queries.js';
import { Reindex } from '../application/reindex.use-case.js';

const flag = (v: string | undefined, fallback: boolean) => (v === undefined ? fallback : v === 'true' || v === '1');

@Controller()
export class DocumentsController {
  constructor(private readonly queries: DocumentQueries, private readonly reindex: Reindex) {}

  @Get('opportunities/:id/documents')
  list(@Param('id') id: string, @Query('kind') kind?: string, @Query('currentOnly') currentOnly?: string, @Query('includeDuplicates') includeDuplicates?: string) {
    return this.queries.list(id, { kind: kind || undefined, currentOnly: flag(currentOnly, false), includeDuplicates: flag(includeDuplicates, true) });
  }

  @Get('opportunities/:id/documents/summary')
  summary(@Param('id') id: string) {
    return this.queries.summary(id);
  }

  @Get('documents/:id')
  get(@Param('id') id: string) {
    return this.queries.get(id);
  }

  @Post('files/:id/analysis')
  analyze(@Param('id') id: string) {
    return this.queries.requestAnalysis(id);
  }

  @Get('embedding-index')
  indexStatus() {
    return this.reindex.status();
  }

  @Post('embedding-index/reindex')
  requestReindex() {
    return this.reindex.request();
  }
}
