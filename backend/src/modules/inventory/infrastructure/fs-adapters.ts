import { createHash } from 'node:crypto';
import { constants, createReadStream, type Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import type { FileHasher, FileScanner, FolderLister, FolderProbe } from '../application/ports.js';
import { isIgnoredFile } from '../domain/file-path.js';
import type { ScanError, ScannedFile } from '../domain/inventory-diff.js';

/** Varredura recursiva das pastas, sem abrir o conteúdo dos arquivos. Atalhos e outros tipos não são seguidos. */
@Injectable()
export class FsFileScanner implements FileScanner {
  async listFolders(rootPath: string): Promise<string[]> {
    const entries = await fs.readdir(rootPath, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  }

  async scan(dir: string): Promise<{ files: ScannedFile[]; errors: ScanError[] }> {
    const files: ScannedFile[] = [];
    const errors: ScanError[] = [];
    const stack: string[] = [''];
    while (stack.length) {
      const rel = stack.pop()!;
      let entries: Dirent[];
      try {
        entries = await fs.readdir(path.join(dir, rel), { withFileTypes: true });
      } catch (e) {
        errors.push({ path: rel, error: (e as NodeJS.ErrnoException).code ?? String(e) });
        continue;
      }
      for (const e of entries) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) stack.push(r);
        else if (e.isFile()) {
          if (isIgnoredFile(e.name)) continue;
          try {
            const st = await fs.stat(path.join(dir, r));
            files.push({ path: r, size: st.size, modifiedAt: st.mtime });
          } catch (err) {
            errors.push({ path: r, error: (err as NodeJS.ErrnoException).code ?? String(err) });
          }
        }
      }
    }
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { files, errors };
  }
}

@Injectable()
export class FsFileHasher implements FileHasher {
  async sha256(absolutePath: string): Promise<string | null> {
    try {
      const h = createHash('sha256');
      for await (const chunk of createReadStream(absolutePath)) h.update(chunk as Buffer);
      return h.digest('hex');
    } catch {
      return null;
    }
  }
}

/** Confere que o caminho existe, é uma pasta e pode ser lido. */
@Injectable()
export class FsFolderProbe implements FolderProbe {
  async refusalReason(folderPath: string): Promise<string | null> {
    if (!folderPath.trim()) return 'Informe o caminho da pasta.';
    if (!path.isAbsolute(folderPath)) return `O caminho "${folderPath}" não é absoluto.`;
    let st;
    try {
      st = await fs.stat(folderPath);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return `A pasta "${folderPath}" não existe.`;
      if (code === 'EACCES' || code === 'EPERM') return `Sem permissão para acessar "${folderPath}".`;
      return `Não foi possível acessar "${folderPath}" (${code ?? e}).`;
    }
    if (!st.isDirectory()) return `"${folderPath}" é um arquivo, não uma pasta.`;
    try {
      await fs.access(folderPath, constants.R_OK | constants.X_OK);
      await fs.readdir(folderPath);
    } catch (e) {
      return `A pasta "${folderPath}" não pode ser lida (${(e as NodeJS.ErrnoException).code ?? e}).`;
    }
    return null;
  }

  async isWritable(folderPath: string): Promise<boolean> {
    try {
      await fs.access(folderPath, constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
}

/** Nomes das subpastas para a navegação do registro; só lê a pasta (readdir), nunca escreve. */
@Injectable()
export class FsFolderLister implements FolderLister {
  async realPath(folderPath: string): Promise<string | null> {
    try {
      const real = await fs.realpath(folderPath);
      return (await fs.stat(real)).isDirectory() ? real : null;
    } catch {
      return null;
    }
  }

  async subfolders(folderPath: string): Promise<string[]> {
    const entries = await fs.readdir(folderPath, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  }
}
