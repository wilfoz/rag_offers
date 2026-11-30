import { Injectable } from '@nestjs/common';
import yauzl from 'yauzl';
import type { ArchiveEntry, ArchiveReader } from '../application/ports.js';

const open = (buf: Buffer) => new Promise<yauzl.ZipFile>((resolve, reject) =>
  yauzl.fromBuffer(buf, { lazyEntries: true, decodeStrings: true, validateEntrySizes: true }, (e, z) => (e || !z ? reject(e ?? new Error('ZIP inválido')) : resolve(z))));

@Injectable()
export class YauzlArchiveReader implements ArchiveReader {
  async entries(bytes: Uint8Array, limits: { maxFiles: number; maxBytes: number }) {
    let zip: yauzl.ZipFile;
    try { zip = await open(Buffer.from(bytes)); } catch { throw new Error('O arquivo não é um ZIP válido (ou está protegido por senha)'); }
    const out: ArchiveEntry[] = [];
    let total = 0;
    let truncated: string | null = null;
    await new Promise<void>((resolve, reject) => {
      zip.on('error', reject);
      zip.on('end', () => resolve());
      zip.on('entry', (entry: yauzl.Entry) => {
        if (/\/$/.test(entry.fileName) || /(^|\/)(__MACOSX|\.DS_Store)/.test(entry.fileName)) { zip.readEntry(); return; }
        if (out.length >= limits.maxFiles) { truncated = `ZIP com mais de ${limits.maxFiles} arquivos: os demais ficaram de fora`; zip.close(); resolve(); return; }
        if (total + entry.uncompressedSize > limits.maxBytes) {
          truncated = `conteúdo descompactado acima de ${(limits.maxBytes / 1048576).toFixed(0)} MB: os demais arquivos ficaram de fora`;
          zip.close(); resolve(); return;
        }
        if (entry.generalPurposeBitFlag & 0x1) { truncated = 'há arquivos protegidos por senha no ZIP'; zip.readEntry(); return; }
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream) { reject(err ?? new Error('Falha ao ler o ZIP')); return; }
          const parts: Buffer[] = [];
          stream.on('data', (c: Buffer) => parts.push(c));
          stream.on('error', reject);
          stream.on('end', () => {
            const buf = Buffer.concat(parts);
            total += buf.length;
            out.push({ path: entry.fileName, bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.length) });
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
    return { entries: out, truncated };
  }
}
