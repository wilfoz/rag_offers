import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { ExtractedContent, TextExtractor } from '../application/ports.js';
import { DefaultTextExtractor, type ExtractorLimits } from './text-extractors.js';

/**
 * Lê cada arquivo numa linha de execução própria, com tempo e memória limitados: um PDF patológico
 * (desenho com milhões de vetores, por exemplo) vira documento com falha, e a fila continua.
 * Fora do código compilado (testes sobre o TypeScript), lê no próprio processo.
 */
export class IsolatedTextExtractor implements TextExtractor {
  private readonly inProcess: DefaultTextExtractor;
  private readonly threadFile = new URL('./extraction-thread.js', import.meta.url);
  private readonly compiled = import.meta.url.endsWith('.js');

  constructor(private readonly limits: ExtractorLimits & { timeoutMs: number; memoryMb?: number }) {
    this.inProcess = new DefaultTextExtractor(limits);
  }

  ocrAvailable() { return this.inProcess.ocrAvailable(); }

  extract(kind: 'pdf' | 'docx' | 'spreadsheet' | 'route' | 'text', bytes: Uint8Array, name: string): Promise<ExtractedContent> {
    if (!this.compiled) return this.inProcess.extract(kind, bytes, name);
    const { timeoutMs, memoryMb, ...limits } = this.limits;
    return new Promise((resolve, reject) => {
      const worker = new Worker(fileURLToPath(this.threadFile), {
        workerData: { kind, bytes, name, limits },
        resourceLimits: { maxOldGenerationSizeMb: memoryMb ?? 1536 },
      });
      let settled = false;
      const finish = (fn: () => void) => { if (settled) return; settled = true; clearTimeout(timer); fn(); void worker.terminate(); };
      const timer = setTimeout(() => finish(() => reject(new Error(`leitura interrompida pelo tempo limite de ${Math.round(timeoutMs / 1000)} s`))), timeoutMs);
      worker.once('message', (m: { ok: boolean; content?: ExtractedContent; error?: string }) =>
        finish(() => (m.ok ? resolve(m.content!) : reject(new Error(m.error)))));
      worker.once('error', (e) => finish(() => reject(new Error(/memory/i.test(e.message) ? 'leitura interrompida: memória excedida' : e.message))));
      worker.once('exit', (code) => finish(() => reject(new Error(`leitura interrompida (código ${code})`))));
    });
  }
}
