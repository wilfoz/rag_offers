import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { Injectable } from '@nestjs/common';
import type { OfferControlFiles, ReadFile } from '../application/ports.js';
import { OFFER_CONTROL_FILE_RE } from '../domain/offer-control-record.js';

@Injectable()
export class FsOfferControlFiles implements OfferControlFiles {
  list(dir: string): string[] {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((n) => OFFER_CONTROL_FILE_RE.test(n) && !n.startsWith('~$'));
  }

  read(filePath: string): ReadFile | null {
    const st = this.stat(filePath);
    if (!st) return null;
    // Abertura só para leitura.
    const content = new Uint8Array(fs.readFileSync(filePath, { flag: 'r' }));
    return { content, ...st, sha256: createHash('sha256').update(content).digest('hex') };
  }

  stat(filePath: string): { size: number; modifiedAt: Date } | null {
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    return st?.isFile() ? { size: st.size, modifiedAt: st.mtime } : null;
  }
}
