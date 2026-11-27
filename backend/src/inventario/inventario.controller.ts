import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { Fila } from '../fila/fila.js';
import { IndicarVigenteDto, RegistrarPastaDto } from './dto.js';
import { OportunidadesService } from './oportunidades.service.js';
import { PastasService } from './pastas.service.js';

const TIPOS_MIME: Record<string, string> = {
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword',
};

@Controller('pastas')
export class PastasController {
  constructor(private readonly pastas: PastasService) {}

  @Get()
  listar() {
    return this.pastas.listar();
  }

  /** Registra uma pasta raiz (somente leitura) e inicia o inventário. */
  @Post()
  registrar(@Body() dto: RegistrarPastaDto) {
    return this.pastas.registrar(dto.caminho);
  }

  /** "Verificar alterações": novo inventário da pasta. */
  @Post(':id/inventarios')
  @HttpCode(202)
  inventariar(@Param('id') id: string) {
    return this.pastas.inventariar(id);
  }

  @Get(':id/inventarios')
  historico(@Param('id') id: string) {
    return this.pastas.historico(id);
  }
}

@Controller('oportunidades')
export class OportunidadesController {
  constructor(private readonly oportunidades: OportunidadesService) {}

  @Get()
  listar() {
    return this.oportunidades.listar();
  }

  @Get(':id')
  obter(@Param('id') id: string) {
    return this.oportunidades.obter(id);
  }

  @Get(':id/arquivos')
  arquivos(@Param('id') id: string, @Query('removidos') removidos?: string) {
    return this.oportunidades.arquivos(id, removidos === 'true');
  }

  /** Versões da planilha de custo por escopo e a indicação atual do vigente. */
  @Get(':id/estudo-custo')
  estudoCusto(@Param('id') id: string) {
    return this.oportunidades.estudoCusto(id);
  }

  @Put(':id/estudo-custo/vigente')
  indicarVigente(@Param('id') id: string, @Body() dto: IndicarVigenteDto) {
    return this.oportunidades.indicarVigente(id, dto);
  }
}

@Controller('arquivos')
export class ArquivosController {
  constructor(private readonly oportunidades: OportunidadesService) {}

  /** Conteúdo do arquivo original, só para leitura ("Abrir arquivo" do painel de origem). */
  @Get(':id/conteudo')
  async conteudo(@Param('id') id: string): Promise<StreamableFile> {
    const a = await this.oportunidades.caminhoAbsoluto(id);
    const st = await fs.stat(a.absoluto).catch(() => null);
    if (!st?.isFile()) throw new NotFoundException(`O arquivo ${a.nome} não está mais na pasta`);
    return new StreamableFile(createReadStream(a.absoluto), {
      type: TIPOS_MIME[a.extensao] ?? 'application/octet-stream',
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
      length: st.size,
    });
  }
}

@Controller('tarefas')
export class TarefasController {
  constructor(private readonly fila: Fila) {}

  @Get(':id')
  async obter(@Param('id') id: string) {
    const t = /^\d+$/.test(id) ? await this.fila.obter(id) : null;
    if (!t) throw new NotFoundException(`Tarefa ${id} não encontrada`);
    return t;
  }
}
