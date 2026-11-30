import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildPdf } from '../../support/documents.js';

// A linha de execução separada só existe no código compilado (npm run build -w backend).
const compiled = path.resolve('dist/modules/documents/infrastructure/isolated-text-extractor.js');

describe.skipIf(!fs.existsSync(compiled))('leitura isolada (código compilado)', () => {
  const load = async () => (await import(pathToFileURL(compiled).href)).IsolatedTextExtractor;
  const limits = { ocrMaxPages: 1, ocrBudgetMs: 1000, sheetMaxRows: 100 };

  it('lê o PDF numa linha de execução própria', async () => {
    const Extractor = await load();
    const r = await new Extractor({ ...limits, timeoutMs: 30_000 }).extract('pdf', buildPdf([['O prazo de execução das obras é de 18 meses.']]), 'a.pdf');
    expect(r).toMatchObject({ textStatus: 'text', pages: 1 });
    expect(r.units[0].text).toContain('18 meses');
  });

  it('arquivo que passa do tempo limite vira falha, sem travar a fila', async () => {
    const Extractor = await load();
    const pages = Array.from({ length: 400 }, (_, i) => [`Página ${i} com texto suficiente para a extração do conteúdo.`]);
    await expect(new Extractor({ ...limits, timeoutMs: 5 }).extract('pdf', buildPdf(pages), 'grande.pdf')).rejects.toThrow(/tempo limite de 0 s/);
  });
});
