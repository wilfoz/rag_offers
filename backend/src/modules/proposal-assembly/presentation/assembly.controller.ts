import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { AssembleProposal } from '../application/assemble-proposal.use-case.js';
import { ClientModels } from '../application/client-models.use-case.js';

const MIME: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
};

@Controller()
export class AssemblyController {
  constructor(private readonly assembly: AssembleProposal, private readonly clientModels: ClientModels) {}

  /** Situação da montagem: proposta entregue, templates, revisões e próxima pasta sugerida. */
  @Get('opportunities/:id/assembly')
  view(@Param('id') id: string, @Query('scope') scope = '') {
    return this.assembly.view(id, scope);
  }

  /** Monta a próxima revisão (PT, PC e histograma) na pasta de destino. */
  @Post('opportunities/:id/assembly')
  @HttpCode(201)
  assemble(@Param('id') id: string, @Body() body: { scope?: string; folder?: string; complementaryFileIds?: unknown }) {
    const ids = Array.isArray(body?.complementaryFileIds) ? body.complementaryFileIds.map(String) : [];
    return this.assembly.assemble(id, body?.scope ?? '', { folder: body?.folder, complementaryFileIds: ids });
  }

  /** Planilhas do cliente candidatas a modelo, modelos escolhidos e sugestões. */
  @Get('opportunities/:id/assembly/price-models')
  priceModels(@Param('id') id: string, @Query('scope') scope = '') {
    return this.clientModels.view(id, scope);
  }

  /** Escolhe o modelo do cliente da planilha de preços ou do cronograma. */
  @Post('opportunities/:id/assembly/price-models')
  @HttpCode(201)
  choosePriceModel(@Param('id') id: string, @Body() body: { scope?: string; kind?: string; documentId?: string }) {
    return this.clientModels.choose(id, body?.scope ?? '', String(body?.kind ?? ''), String(body?.documentId ?? ''));
  }

  /** Pede as sugestões do modelo de linguagem (fila suggest_price_mapping). */
  @Post('price-models/:id/suggestions')
  @HttpCode(202)
  suggest(@Param('id') id: string) {
    return this.clientModels.requestSuggestions(id);
  }

  /** Confirma ou recusa uma sugestão; só as confirmadas são gravadas na cópia do modelo. */
  @Put('price-suggestions/:id')
  decide(@Param('id') id: string, @Body() body: { status?: string }) {
    return this.clientModels.decide(id, String(body?.status ?? ''));
  }

  /** Aprovação do orçamentista: a minuta continua sem ser "entregue". */
  @Post('proposal-drafts/:id/approve')
  @HttpCode(200)
  approve(@Param('id') id: string) {
    return this.assembly.approve(id);
  }

  /** Arquivo gerado ("Abrir minuta"). */
  @Get('proposal-drafts/:id/files/:name')
  async file(@Param('id') id: string, @Param('name') name: string): Promise<StreamableFile> {
    const f = await this.assembly.file(id, name);
    const ext = f.name.split('.').pop()!.toLowerCase();
    return new StreamableFile(f.bytes, { type: MIME[ext] ?? 'application/octet-stream', disposition: `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, length: f.bytes.length });
  }
}
