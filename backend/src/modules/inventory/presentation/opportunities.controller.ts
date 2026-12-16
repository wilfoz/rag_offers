import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import { Body, Controller, Get, NotFoundException, Param, Put, Query, StreamableFile } from '@nestjs/common';
import { OpportunityQueries } from '../application/opportunity-queries.js';
import { ProposalDocuments } from '../application/proposal-documents.use-case.js';
import { SelectCostStudy } from '../application/select-cost-study.use-case.js';
import { CostStudySelectionDto } from './dto.js';

const MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword',
};

@Controller('opportunities')
export class OpportunitiesController {
  constructor(private readonly queries: OpportunityQueries, private readonly selectCostStudy: SelectCostStudy, private readonly documents: ProposalDocuments) {}

  @Get()
  list() {
    return this.queries.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.queries.get(id);
  }

  /** Arquivos inventariados, com a marca de anexado à proposta e a situação da análise. */
  @Get(':id/files')
  files(@Param('id') id: string, @Query('includeRemoved') includeRemoved?: string) {
    return this.documents.files(id, includeRemoved === 'true');
  }

  /** Versões da planilha de custo por escopo e a indicação atual do vigente. */
  @Get(':id/cost-study')
  costStudy(@Param('id') id: string) {
    return this.queries.costStudy(id);
  }

  @Put(':id/cost-study/selection')
  select(@Param('id') id: string, @Body() dto: CostStudySelectionDto) {
    return this.selectCostStudy.execute(id, dto);
  }
}

@Controller('files')
export class FilesController {
  constructor(private readonly queries: OpportunityQueries) {}

  /** Conteúdo do arquivo original, só para leitura ("Abrir arquivo" do painel de origem). */
  @Get(':id/content')
  async content(@Param('id') id: string): Promise<StreamableFile> {
    const f = await this.queries.locateFile(id);
    const st = await fs.stat(f.absolutePath).catch(() => null);
    if (!st?.isFile()) throw new NotFoundException(`O arquivo ${f.name} não está mais na pasta`);
    return new StreamableFile(createReadStream(f.absolutePath), {
      type: MIME_TYPES[f.extension] ?? 'application/octet-stream',
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      length: st.size,
    });
  }
}
