import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { FillProjectFields } from '../application/fill-project-fields.use-case.js';
import { ProjectPageQueries } from '../application/project-page.queries.js';

@Controller('opportunities/:id/project')
export class ProjectPageController {
  constructor(private readonly queries: ProjectPageQueries, private readonly fill: FillProjectFields) {}

  /** Seções e campos com a origem, pendências e a situação no Controle de Ofertas. */
  @Get()
  get(@Param('id') id: string, @Query('scope') scope = '') {
    return this.queries.get(id, scope);
  }

  /** Preenche pelos documentos do cliente os campos que não estão na planilha (tarefa fill_project_fields). */
  @Post('fields')
  request(@Param('id') id: string, @Body() body: { scope?: string }) {
    return this.fill.request(id, body?.scope ?? '');
  }

  /** Oportunidade não analisada: põe na fila a análise dos arquivos pendentes. */
  @Post('analysis')
  @HttpCode(200)
  analysis(@Param('id') id: string) {
    return this.queries.startAnalysis(id);
  }
}
