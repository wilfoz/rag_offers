import { type INestApplication, ValidationPipe } from '@nestjs/common';

/** Configuração comum da aplicação HTTP (usada também nos testes). */
export function configurarApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
  return app;
}
