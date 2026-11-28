import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { GetExtractionReview } from '../application/get-extraction-review.use-case.js';
import { RequestExtraction } from '../application/request-extraction.use-case.js';

export class RequestExtractionDto {
  @IsOptional()
  @IsString()
  scope?: string;

  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

@Controller('opportunities/:id/extraction')
export class ExtractionController {
  constructor(private readonly review: GetExtractionReview, private readonly request: RequestExtraction) {}

  /** Conferência da extração da planilha vigente do escopo (tela Planilha vigente). */
  @Get()
  get(@Param('id') id: string, @Query('scope') scope?: string) {
    return this.review.execute(id, scope ?? '');
  }

  /** Põe na fila a extração da planilha vigente do escopo. */
  @Post()
  @HttpCode(202)
  create(@Param('id') id: string, @Body() dto: RequestExtractionDto) {
    return this.request.execute(id, dto.scope ?? '', dto.force ?? false);
  }
}
