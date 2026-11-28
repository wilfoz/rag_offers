import { Module } from '@nestjs/common';
import { InventarioModule } from '../inventario/inventario.module.js';
import { ControleController, ControleOportunidadeController } from './controle.controller.js';
import { ControleService } from './controle.service.js';

@Module({
  imports: [InventarioModule],
  controllers: [ControleController, ControleOportunidadeController],
  providers: [ControleService],
})
export class ControleModule {}
