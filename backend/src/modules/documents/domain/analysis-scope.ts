/** O que é analisado (decisão de 28/11/2026: tudo, com limites configuráveis). */

export type ExtractorKind = 'pdf' | 'docx' | 'spreadsheet' | 'zip' | 'route' | 'text';

const BY_EXTENSION: Record<string, ExtractorKind> = {
  pdf: 'pdf', docx: 'docx', xlsx: 'spreadsheet', xlsm: 'spreadsheet', zip: 'zip', kmz: 'route', kml: 'route', txt: 'text', csv: 'text',
};

const NOT_SUPPORTED: Record<string, string> = {
  rar: 'formato RAR não suportado; extraia o conteúdo para que os arquivos entrem na análise',
  '7z': 'formato 7z não suportado',
  xlsb: 'planilha binária do Excel (.xlsb) não suportada',
  xls: 'planilha do Excel 97-2003 (.xls) não suportada',
  doc: 'documento do Word 97-2003 (.doc) não suportado',
  pptx: 'apresentação fora dos formatos analisados',
  mpp: 'cronograma do MS Project fora dos formatos analisados',
};

const IMAGES = new Set(['jpg', 'jpeg', 'png', 'gif', 'bmp', 'tif', 'tiff', 'heic', 'webp']);

export interface AnalysisLimits {
  maxBytes: number; zipMaxDepth: number; zipMaxFiles: number; zipMaxBytes: number; ocrMaxPages: number; sheetMaxRows: number;
  /** Tempo de OCR por documento; as páginas restantes ficam sem leitura, com o motivo registrado. */
  ocrBudgetMs: number;
  /** Tempo máximo da leitura de um arquivo; passado o limite, o documento fica como falha e a fila segue. */
  extractionTimeoutMs: number;
}
export const DEFAULT_LIMITS: AnalysisLimits = {
  maxBytes: 50 * 1024 * 1024, zipMaxDepth: 3, zipMaxFiles: 500, zipMaxBytes: 200 * 1024 * 1024, ocrMaxPages: 30, sheetMaxRows: 3000,
  ocrBudgetMs: 5 * 60_000, extractionTimeoutMs: 10 * 60_000,
};

export type ScopeDecision = { analyze: true; extractor: ExtractorKind } | { analyze: false; reason: string };

export function analysisScope(file: { extension: string; size: number }, limits: AnalysisLimits = DEFAULT_LIMITS): ScopeDecision {
  const ext = file.extension.toLowerCase();
  if (ext === 'dwg') return { analyze: false, reason: 'DWG fora da análise' };
  if (IMAGES.has(ext)) return { analyze: false, reason: 'imagem solta fora da análise' };
  const extractor = BY_EXTENSION[ext];
  if (!extractor) return { analyze: false, reason: NOT_SUPPORTED[ext] ?? `formato .${ext || '(sem extensão)'} fora da análise` };
  if (file.size > limits.maxBytes) {
    return { analyze: false, reason: `arquivo de ${(file.size / 1048576).toFixed(1)} MB acima do limite de ${(limits.maxBytes / 1048576).toFixed(0)} MB` };
  }
  return { analyze: true, extractor };
}
