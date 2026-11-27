import { Controller, Get } from '@nestjs/common';
import { Db } from './db/db.js';

@Controller('saude')
export class SaudeController {
  constructor(private readonly db: Db) {}

  @Get()
  async saude() {
    await this.db.query('SELECT 1');
    return { ok: true };
  }
}
