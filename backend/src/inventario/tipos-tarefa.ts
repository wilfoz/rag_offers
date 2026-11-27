/** Tipos de tarefa da fila usados pelo inventário. */
export const TAREFA_INVENTARIO = 'inventariar_pasta';
/** Análise de conteúdo de um arquivo; o executor chega nas mudanças seguintes (planilhas, documentos). */
export const TAREFA_ANALISE = 'analisar_arquivo';

export const chaveInventario = (pastaRaizId: string | number) => `inventario:pasta:${pastaRaizId}`;
export const chaveAnalise = (arquivoId: string | number) => `analise:arquivo:${arquivoId}`;
