import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { CostTemplates } from '../application/cost-templates.use-case.js';
import { ProposalDocuments } from '../application/proposal-documents.use-case.js';
import { AttachProposalDocumentsDto, CostTemplateChoiceDto } from './dto.js';

/** Preparação da proposta (add-proposal-documents): documentos anexados e planilha da proposta. */
@Controller('opportunities')
export class ProposalDocumentsController {
  constructor(private readonly documents: ProposalDocuments, private readonly templates: CostTemplates) {}

  @Get(':id/proposal-documents')
  list(@Param('id') id: string) {
    return this.documents.list(id);
  }

  /** Anexa arquivos já inventariados da oportunidade e informa a situação da análise de cada um. */
  @Post(':id/proposal-documents')
  attach(@Param('id') id: string, @Body() dto: AttachProposalDocumentsDto) {
    return this.documents.attach(id, dto.fileIds);
  }

  /** Retira o documento da proposta; a análise concluída fica, a pendente é cancelada. */
  @Delete(':id/proposal-documents/:fileId')
  detach(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.documents.detach(id, fileId);
  }

  /** Planilha da proposta por escopo: vigente, versões na pasta e planilha-modelo escolhida. */
  @Get(':id/proposal-workbook')
  workbook(@Param('id') id: string) {
    return this.templates.proposalWorkbook(id);
  }

  @Put(':id/cost-template')
  chooseTemplate(@Param('id') id: string, @Body() dto: CostTemplateChoiceDto) {
    return this.templates.choose(id, dto.scope ?? '', dto.fileName);
  }

  @Delete(':id/cost-template')
  removeTemplate(@Param('id') id: string, @Query('scope') scope?: string) {
    return this.templates.remove(id, scope ?? '');
  }
}

/** Planilhas-modelo disponíveis na pasta de templates. */
@Controller('cost-templates')
export class CostTemplatesController {
  constructor(private readonly templates: CostTemplates) {}

  @Get()
  list() {
    return this.templates.available();
  }
}
