// Ponto de entrada do pacote. Os módulos em src/lib e src/types.ts são cópias sem alteração do
// lt-ofertas-dashboard (ver ORIGEM.md); acrescentar código novo fora de src/lib.
export * from './types';
export * from './lib/xlsxlite';
export * from './lib/extract';
export * from './lib/model';
export * from './lib/scan';
export * from './lib/xlsxwrite';
// Extração pelo mapa declarativo (add-cost-workbook-extraction): módulos novos, fora de src/lib.
export * from './extracao/leitor';
export * from './extracao/mapa';
export * from './extracao/modelo';
export * from './extracao/motor';
export * from './extracao/extratores';
export * from './extracao/extrair';
