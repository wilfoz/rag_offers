import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { BrowseFolders } from '../application/browse-folders.use-case.js';
import { RegisterRootFolder } from '../application/register-root-folder.use-case.js';
import { RootFolderQueries } from '../application/root-folder-queries.js';
import { RootFolderRemoval } from '../application/root-folder-removal.use-case.js';
import { PurgeRootFolderDto, RegisterRootFolderDto } from './dto.js';

@Controller('root-folders')
export class RootFoldersController {
  constructor(
    private readonly register: RegisterRootFolder,
    private readonly queries: RootFolderQueries,
    private readonly removal: RootFolderRemoval,
  ) {}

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

  /** Remove (desativa) a pasta: sai das listas e do inventário; os dados ficam guardados. Os originais não são tocados. */
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.removal.remove(id);
  }

  /** Apaga os dados de uma pasta removida, confirmados pelo nome da pasta. */
  @Post(':id/purge')
  @HttpCode(200)
  purge(@Param('id') id: string, @Body() dto: PurgeRootFolderDto) {
    return this.removal.purge(id, dto.name);
  }
}

/** Navegação pelas pastas do servidor para registrar a pasta raiz, a partir de um local montado (cópia local ou pasta-mãe). */
@Controller('folders')
export class FoldersController {
  constructor(private readonly browse: BrowseFolders) {}

  @Get()
  list(@Query('path') folderPath = '') {
    return this.browse.execute(folderPath);
  }
}
