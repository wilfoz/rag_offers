/** Extração da planilha de custo vigente de um escopo (add-cost-workbook-extraction). */
export const TAREFA_EXTRACAO = 'extrair_planilha_custo';

export interface CargaExtracao {
  oportunidadeId: string;
  escopo: string;
  arquivoId: string;
  /** Refaz a extração mesmo quando a versão do arquivo e do mapa já foi extraída. */
  forcar?: boolean;
}

export const chaveExtracao = (arquivoId: string | number) => `extracao:arquivo:${arquivoId}`;
