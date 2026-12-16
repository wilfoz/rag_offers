import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, readConfig } from '../../config/app-config.js';
import { Database } from './database.js';
import { UNIT_OF_WORK } from '../application/unit-of-work.port.js';
import { PgUnitOfWork } from './pg-unit-of-work.js';

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => readConfig() }, Database, { provide: UNIT_OF_WORK, useClass: PgUnitOfWork }],
  exports: [APP_CONFIG, Database, UNIT_OF_WORK],
})
export class DatabaseModule {}
