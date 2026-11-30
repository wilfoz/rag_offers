import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import type { ContentReader } from '../application/ports.js';

/** Lê o arquivo original só para leitura (flag "r"); nunca grava na pasta de propostas. */
@Injectable()
export class FsContentReader implements ContentReader {
  async read(absolutePath: string): Promise<Uint8Array> {
    const buf = await fs.readFile(absolutePath, { flag: 'r' });
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  }

  sha256(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
  }
}
