import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { OpportunityForms } from '../application/opportunity-forms.use-case.js';

@Controller()
export class FormsController {
  constructor(private readonly forms: OpportunityForms) {}

  /** Fichas A, B e C: valores com a fonte, campos manuais, riscos propostos e fichas geradas. */
  @Get('opportunities/:id/forms')
  view(@Param('id') id: string, @Query('scope') scope = '') {
    return this.forms.view(id, scope);
  }

  /** Pede a proposta de riscos (fila propose_form_risks). */
  @Post('opportunities/:id/forms/risks')
  @HttpCode(202)
  proposeRisks(@Param('id') id: string, @Body() body: { scope?: string }) {
    return this.forms.requestRisks(id, body?.scope ?? '');
  }

  /** Descarta ou restaura um risco proposto. */
  @Put('form-risks/:id')
  discard(@Param('id') id: string, @Body() body: { discarded?: unknown }) {
    return this.forms.setDiscarded(id, body?.discarded === true);
  }

  /** Gera a ficha como arquivo novo na pasta de destino. */
  @Post('opportunities/:id/forms')
  @HttpCode(201)
  generate(@Param('id') id: string, @Body() body: { scope?: string; form?: string; folder?: string }) {
    return this.forms.generate(id, body?.scope ?? '', String(body?.form ?? ''), body?.folder);
  }

  /** Arquivo da ficha gerada. */
  @Get('opportunity-forms/:id/file')
  async file(@Param('id') id: string): Promise<StreamableFile> {
    const f = await this.forms.file(id);
    return new StreamableFile(f.bytes, {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, length: f.bytes.length,
    });
  }
}
