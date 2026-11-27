import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { configurarApp } from './app.js';
import { AppModule } from './app.module.js';
import { CONFIG, type Config } from './config.js';
import { Db } from './db/db.js';
import { migrar } from './db/migrar.js';

async function iniciar() {
  const app = configurarApp(await NestFactory.create(AppModule));
  await migrar(app.get(Db).pool);
  const config = app.get<Config>(CONFIG);
  await app.listen(config.porta, '0.0.0.0');
  console.log(`API ouvindo na porta ${config.porta}`);
}

void iniciar();
