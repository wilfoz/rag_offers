// Ponto de entrada do pacote. Os módulos em src/lib e src/types.ts são cópias sem alteração do
// lt-ofertas-dashboard (ver ORIGEM.md); acrescentar código novo fora de src/lib.
export * from './types';
export * from './lib/xlsxlite';
export * from './lib/extract';
export * from './lib/model';
export * from './lib/scan';
export * from './lib/xlsxwrite';
// Extração pelo mapa declarativo (add-cost-workbook-extraction): módulos novos, fora de src/lib.
export * from './extraction/reader';
export * from './extraction/extraction-map';
export * from './extraction/model';
export * from './extraction/engine';
export * from './extraction/extractors';
export * from './extraction/extract-cost-workbook';
