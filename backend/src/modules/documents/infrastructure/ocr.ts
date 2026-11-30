// Reconhecimento de texto de páginas digitalizadas: pdftoppm (Poppler) e tesseract, por linha de comando.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Maior lado da imagem enviada ao tesseract: folhas A0 a 200 dpi passam de 60 megapixels e levam horas. */
const MAX_IMAGE_SIDE = 3000;
const PAGE_TIMEOUT_MS = 120_000;

export interface OcrResult {
  texts: Map<number, string>;
  /** Páginas em que o reconhecimento falhou (ficam sem texto; o documento segue). */
  failed: number[];
  /** Páginas não processadas porque o orçamento de tempo acabou. */
  skippedByBudget: number[];
}

export class TesseractOcr {
  private available: Promise<boolean> | null = null;

  constructor(private readonly languages = process.env.OCR_LANGUAGES || 'por+spa') {}

  isAvailable(): Promise<boolean> {
    this.available ??= Promise.all([run('pdftoppm', ['-v']), run('tesseract', ['--version'])]).then(() => true, () => false);
    return this.available;
  }

  /** Texto das páginas pedidas do PDF (1 = primeira), dentro do orçamento de tempo do documento. */
  async pages(pdf: Uint8Array, pages: number[], budgetMs: number): Promise<OcrResult> {
    const started = Date.now();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rag-ocr-'));
    const result: OcrResult = { texts: new Map(), failed: [], skippedByBudget: [] };
    try {
      const file = path.join(dir, 'doc.pdf');
      await fs.writeFile(file, pdf);
      for (const p of pages) {
        if (Date.now() - started > budgetMs) { result.skippedByBudget.push(p); continue; }
        const prefix = path.join(dir, `p${p}`);
        try {
          await run('pdftoppm', ['-f', String(p), '-l', String(p), '-r', '200', '-scale-to', String(MAX_IMAGE_SIDE), '-gray', '-png', '-singlefile', file, prefix], { timeout: PAGE_TIMEOUT_MS });
          const { stdout } = await run('tesseract', [`${prefix}.png`, 'stdout', '-l', this.languages, '--psm', '3'], { timeout: PAGE_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 });
          result.texts.set(p, stdout);
        } catch {
          result.failed.push(p);
        } finally {
          await fs.rm(`${prefix}.png`, { force: true });
        }
      }
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
    return result;
  }
}
