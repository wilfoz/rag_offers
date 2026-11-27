/** Varredura recursiva da pasta de uma oportunidade, sem abrir o conteúdo dos arquivos (tarefa 3.3). */
import fs from 'node:fs/promises';
import path from 'node:path';
import { ignorarArquivo } from './caminho.js';

export interface ArquivoVisto {
  /** Relativo à pasta varrida, com "/" como separador. */
  caminho: string;
  tamanho: number;
  modificadoEm: Date;
}

export interface ErroVarredura {
  /** Pasta relativa ("" é a própria raiz). */
  caminho: string;
  erro: string;
}

export interface ResultadoVarredura {
  arquivos: ArquivoVisto[];
  /** Pastas ou arquivos que não puderam ser lidos. */
  erros: ErroVarredura[];
}

export async function varrer(raiz: string): Promise<ResultadoVarredura> {
  const arquivos: ArquivoVisto[] = [];
  const erros: ErroVarredura[] = [];
  const pilha: string[] = [''];
  while (pilha.length) {
    const rel = pilha.pop()!;
    let entradas: import('node:fs').Dirent[];
    try {
      entradas = await fs.readdir(path.join(raiz, rel), { withFileTypes: true });
    } catch (e) {
      erros.push({ caminho: rel, erro: (e as NodeJS.ErrnoException).code ?? String(e) });
      continue;
    }
    for (const e of entradas) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) pilha.push(r);
      else if (e.isFile()) {
        if (ignorarArquivo(e.name)) continue;
        try {
          const st = await fs.stat(path.join(raiz, r));
          arquivos.push({ caminho: r, tamanho: st.size, modificadoEm: st.mtime });
        } catch (err) {
          erros.push({ caminho: r, erro: (err as NodeJS.ErrnoException).code ?? String(err) });
        }
      }
      // Atalhos e outros tipos não são seguidos.
    }
  }
  arquivos.sort((a, b) => (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0));
  return { arquivos, erros };
}

/** Verdadeiro se o caminho está dentro de uma pasta que não pôde ser lida. */
export function sobPastaIlegivel(caminho: string, erros: ErroVarredura[]): boolean {
  return erros.some((e) => e.caminho === '' || caminho === e.caminho || caminho.startsWith(`${e.caminho}/`));
}
