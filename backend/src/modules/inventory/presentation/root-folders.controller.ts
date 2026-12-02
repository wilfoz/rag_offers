import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { BrowseFolders } from '../application/browse-folders.use-case.js';
import { RegisterRootFolder } from '../application/register-root-folder.use-case.js';
import { RootFolderQueries } from '../application/root-folder-queries.js';
import { RegisterRootFolderDto } from './dto.js';

@Controller('root-folders')
export class RootFoldersController {
  constructor(private readonly register: RegisterRootFolder, private readonly queries: RootFolderQueries) {}

  @Get()
  list() {
    return this.queries.list();
  }

  /** Registra uma pasta raiz (somente leitura) e inicia o inventário. */
  @Post()
  create(@Body() dto: RegisterRootFolderDto) {
    return this.register.execute(dto.path);
  }

  /** "Verificar alterações": novo inventário da pasta. */
  @Post(':id/inventories')
  @HttpCode(202)
  inventory(@Param('id') id: string) {
    return this.register.enqueueInventory(id);
  }

  @Get(':id/inventories')
  history(@Param('id') id: string) {
    return this.queries.history(id);
  }
}

/** Navegação pelas pastas do servidor para registrar a pasta raiz, a partir da pasta de propostas montada. */
@Controller('folders')
export class FoldersController {
  constructor(private readonly browse: BrowseFolders) {}

  @Get()
  list(@Query('path') relative = '') {
    return this.browse.execute(relative);
  }
}
