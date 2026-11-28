import { Module } from '@nestjs/common';
import { FilaModule } from '../fila/fila.module.js';
import { ArquivosController, OportunidadesController, PastasController, TarefasController } from './inventario.controller.js';
import { InventarioService } from './inventario.service.js';
import { OportunidadesService } from './oportunidades.service.js';
import { PastasService } from './pastas.service.js';

@Module({
  imports: [FilaModule],
  controllers: [PastasController, OportunidadesController, ArquivosController, TarefasController],
  providers: [InventarioService, PastasService, OportunidadesService],
  exports: [InventarioService, OportunidadesService],
})
export class InventarioModule {}
