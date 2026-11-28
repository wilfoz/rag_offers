import fs from 'node:fs';
import path from 'node:path';

/** Escreve um arquivo (conteúdo ou n bytes) criando as pastas, com a data de modificação opcional. */
export function writeFile(root: string, rel: string, content: string | number | Uint8Array = 'x', mtime?: Date) {
  const p = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, typeof content === 'number' ? Buffer.alloc(content, 1) : content);
  if (mtime) fs.utimesSync(p, mtime, mtime);
}
