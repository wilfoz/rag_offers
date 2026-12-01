// Pasta de saída dos arquivos gerados (montada em /data/output no contêiner): subpastas relativas, criação exclusiva,
// todos os arquivos ou nenhum. A pasta das propostas é somente leitura e nunca passa por aqui.
import fs from 'node:fs/promises';
import path from 'node:path';
import type { OutputStore } from '../../application/output-store.port.js';

/** Pasta de saída: subpastas relativas, criação exclusiva, todos os arquivos ou nenhum. */
export class FsOutputStore implements OutputStore {
  constructor(private readonly root: string) {}

  private dir(folder: string) {
    const root = path.resolve(this.root);
    const dir = path.resolve(root, ...folder.split('/'));
    if (dir !== root && !dir.startsWith(root + path.sep)) throw new Error('Pasta de destino fora da pasta de saída');
    return dir;
  }

  async existing(folder: string, names: string[]) {
    const dir = this.dir(folder);
    const out: string[] = [];
    for (const n of names) if (await fs.stat(path.join(dir, n)).then(() => true, () => false)) out.push(n);
    return out;
  }

  async writeAll(folder: string, files: { name: string; bytes: Uint8Array }[]) {
    const dir = this.dir(folder);
    await fs.mkdir(dir, { recursive: true });
    const written: string[] = [];
    try {
      for (const f of files) {
        const file = path.join(dir, f.name);
        await fs.writeFile(file, f.bytes, { flag: 'wx' });
        written.push(file);
      }
    } catch (e) {
      // Só os arquivos criados agora, por esta gravação, são desfeitos.
      await Promise.all(written.map((w) => fs.rm(w, { force: true })));
      throw e;
    }
  }

  async read(folder: string, name: string) {
    const buf = await fs.readFile(path.join(this.dir(folder), path.basename(name)), { flag: 'r' });
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  }
}
