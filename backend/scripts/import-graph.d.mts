// Tipos de import-graph.mjs, para os testes em TypeScript.
export declare const SPREADSHEETS_PACKAGE: '@rag-ofertas/spreadsheets';
export declare const LAYERS: readonly string[];
export declare const BACKEND_SRC: string;

export interface ParsedImport { specifier: string; kind: 'import' | 'export' | 'dynamic'; typeOnly: boolean }
export interface FileClass { module: string; layer: string; group: string }
export interface GraphFile extends FileClass { path: string }
export interface ImportEdge extends ParsedImport { from: string; to: string | null; external: string | null }
export interface ImportGraph { files: GraphFile[]; edges: ImportEdge[] }

export declare function parseImports(sourceText: string, fileName?: string): ParsedImport[];
export declare function classify(relPath: string): FileClass;
export declare function packageOf(specifier: string): string;
export declare function buildImportGraph(srcDir?: string): ImportGraph;
