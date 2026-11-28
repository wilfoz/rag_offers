import { Module } from '@nestjs/common';
import { FilaModule } from '../fila/fila.module.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { ExtracaoController } from './extracao.controller.js';
import { ExtracaoService } from './extracao.service.js';

@Module({
  imports: [FilaModule, InventarioModule],
  controllers: [ExtracaoController],
  providers: [ExtracaoService],
  exports: [ExtracaoService],
})
export class ExtracaoModule {}
