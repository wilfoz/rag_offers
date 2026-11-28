import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { ExtracaoService } from './extracao.service.js';

export class SolicitarExtracaoDto {
  @IsOptional()
  @IsString()
  escopo?: string;

  @IsOptional()
  @IsBoolean()
  forcar?: boolean;
}

@Controller('oportunidades/:id/extracao')
export class ExtracaoController {
  constructor(private readonly extracao: ExtracaoService) {}

  /** Conferência da extração da planilha vigente do escopo (tela Planilha vigente). */
  @Get()
  conferencia(@Param('id') id: string, @Query('escopo') escopo?: string) {
    return this.extracao.conferencia(id, escopo ?? '');
  }

  /** Põe na fila a extração da planilha vigente do escopo. */
  @Post()
  @HttpCode(202)
  solicitar(@Param('id') id: string, @Body() dto: SolicitarExtracaoDto) {
    return this.extracao.solicitar(id, dto.escopo ?? '', dto.forcar ?? false);
  }
}
