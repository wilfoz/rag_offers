import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DbModule } from './db/db.module.js';
import { Db } from './db/db.js';
import { migrar } from './db/migrar.js';
import { ExtracaoModule } from './extracao/extracao.module.js';
import { ExtracaoService } from './extracao/extracao.service.js';
import { TAREFA_EXTRACAO, type CargaExtracao } from './extracao/tipos-tarefa.js';
import { FilaModule } from './fila/fila.module.js';
import { Trabalhador } from './fila/trabalhador.js';
import { InventarioModule } from './inventario/inventario.module.js';
import { InventarioService } from './inventario/inventario.service.js';
import { TAREFA_INVENTARIO } from './inventario/tipos-tarefa.js';

@Module({ imports: [DbModule, FilaModule, InventarioModule, ExtracaoModule] })
class WorkerModule {}

/** Processo trabalhador: executa as tarefas longas da fila, fora da API. */
async function iniciar() {
  const ctx = await NestFactory.createApplicationContext(WorkerModule);
  await migrar(ctx.get(Db).pool);
  const trabalhador = ctx.get(Trabalhador);
  const inventario = ctx.get(InventarioService);
  trabalhador.registrar(TAREFA_INVENTARIO, (t) => inventario.executar(String(t.carga.pastaRaizId), t.id));
  const extracao = ctx.get(ExtracaoService);
  trabalhador.registrar(TAREFA_EXTRACAO, (t) => extracao.executar(t.carga as unknown as CargaExtracao, t.id));
  const parar = () => { void trabalhador.parar().then(() => ctx.close()); };
  process.once('SIGTERM', parar);
  process.once('SIGINT', parar);
  await trabalhador.iniciar();
}

void iniciar();
