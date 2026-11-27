import { Global, Module } from '@nestjs/common';
import { CONFIG, lerConfig } from '../config.js';
import { Db } from './db.js';

@Global()
@Module({
  providers: [{ provide: CONFIG, useFactory: () => lerConfig() }, Db],
  exports: [CONFIG, Db],
})
export class DbModule {}
