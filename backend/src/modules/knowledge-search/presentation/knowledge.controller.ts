import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { AskQuestion } from '../application/ask-question.use-case.js';

@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly ask: AskQuestion) {}

  @Get('filters')
  filters() {
    return this.ask.filterOptions();
  }

  @Post('queries')
  @HttpCode(200)
  query(@Body() body: { question?: string; filters?: Record<string, unknown> }) {
    return this.ask.execute(body ?? {});
  }

  @Get('queries')
  recent(@Query('limit') limit?: string) {
    return this.ask.recent(limit ? Number(limit) : undefined);
  }

  @Get('queries/:id')
  get(@Param('id') id: string) {
    return this.ask.get(id);
  }

  @Post('queries/:id/translation')
  @HttpCode(200)
  translate(@Param('id') id: string, @Body() body: { target?: 'es' | 'pt' }) {
    return this.ask.translate(id, body?.target === 'pt' ? 'pt' : 'es');
  }
}
