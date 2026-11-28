/** Tipos de tarefa da fila usados pelo inventário. */
export const INVENTORY_TASK = 'inventory_root_folder';
/** Análise de conteúdo de um arquivo; o executor chega nas mudanças seguintes (documentos). */
export const ANALYZE_FILE_TASK = 'analyze_file';

export const inventoryTaskKey = (rootFolderId: string | number) => `inventory:root-folder:${rootFolderId}`;
export const analysisTaskKey = (fileId: string | number) => `analysis:file:${fileId}`;
