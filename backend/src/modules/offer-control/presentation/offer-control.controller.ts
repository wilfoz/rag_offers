import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { ImportOfferControl } from '../application/import-offer-control.use-case.js';
import { OfferControlQueries } from '../application/offer-control-queries.js';

export class ImportOfferControlDto {
  /** Caminho do arquivo; sem ele, a versão mais recente da pasta de templates. */
  @IsOptional()
  @IsString()
  path?: string;
}

@Controller('offer-control')
export class OfferControlController {
  constructor(private readonly importer: ImportOfferControl, private readonly queries: OfferControlQueries) {}

  /** Versões do Controle de Ofertas encontradas na pasta de templates. */
  @Get('files')
  files() {
    return this.importer.availableFiles();
  }

  @Post('imports')
  import(@Body() dto: ImportOfferControlDto) {
    return this.importer.execute(dto.path);
  }

  @Get('imports')
  imports() {
    return this.queries.imports();
  }

  /** Registros sem oportunidade correspondente (e os lotes de leilão ambíguos). */
  @Get('unmatched')
  unmatched(@Query('year') year?: string) {
    return this.queries.unmatched(year && /^\d{4}$/.test(year) ? Number(year) : undefined);
  }

  @Get('records/:id')
  record(@Param('id') id: string) {
    return this.queries.record(id);
  }
}

@Controller('opportunities/:id/offer-control')
export class OpportunityOfferControlController {
  constructor(private readonly queries: OfferControlQueries) {}

  /** Histórico de revisões, revisão vigente e resultado da oportunidade. */
  @Get()
  get(@Param('id') id: string) {
    return this.queries.forOpportunity(id);
  }
}
