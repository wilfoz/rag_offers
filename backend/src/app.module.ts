import { Module } from '@nestjs/common';
import { DbModule } from './db/db.module.js';
import { ExtracaoModule } from './extracao/extracao.module.js';
import { FilaModule } from './fila/fila.module.js';
import { InventarioModule } from './inventario/inventario.module.js';
import { SaudeController } from './saude.controller.js';

@Module({ imports: [DbModule, FilaModule, InventarioModule, ExtracaoModule], controllers: [SaudeController] })
export class AppModule {}
