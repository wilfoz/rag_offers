import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { ControleService } from './controle.service.js';

export class ImportarControleDto {
  /** Caminho do arquivo; sem ele, a versão mais recente da pasta de templates. */
  @IsOptional()
  @IsString()
  caminho?: string;
}

@Controller('controle')
export class ControleController {
  constructor(private readonly controle: ControleService) {}

  /** Versões do Controle de Ofertas encontradas na pasta de templates. */
  @Get('arquivos')
  arquivos() {
    return this.controle.arquivosDisponiveis();
  }

  @Post('importacoes')
  importar(@Body() dto: ImportarControleDto) {
    return this.controle.importar(dto.caminho);
  }

  @Get('importacoes')
  importacoes() {
    return this.controle.importacoes();
  }

  /** Registros sem oportunidade correspondente (e os lotes de leilão ambíguos). */
  @Get('sem-oportunidade')
  semOportunidade(@Query('ano') ano?: string) {
    return this.controle.semOportunidade(ano && /^\d{4}$/.test(ano) ? Number(ano) : undefined);
  }

  @Get('registros/:id')
  registro(@Param('id') id: string) {
    return this.controle.registro(id);
  }
}

@Controller('oportunidades/:id/controle')
export class ControleOportunidadeController {
  constructor(private readonly controle: ControleService) {}

  /** Histórico de revisões, revisão vigente e resultado da oportunidade. */
  @Get()
  situacao(@Param('id') id: string) {
    return this.controle.situacao(id);
  }
}
