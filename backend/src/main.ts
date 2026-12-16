import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';
import { configureHttpApp } from './http-app.js';
import { Database } from './shared/database/database.js';
import { migrate } from './shared/database/migrate.js';

async function bootstrap() {
  const app = configureHttpApp(await NestFactory.create(AppModule));
  await migrate(app.get(Database).pool);
  const config = app.get<AppConfig>(APP_CONFIG);
  await app.listen(config.port, config.apiHost);
  console.log(`API ouvindo na porta ${config.port}`);
}

void bootstrap();
