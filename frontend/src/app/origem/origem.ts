/**
 * Origem de um valor apresentado (app-shell, "Painel de origem"). Todo valor da interface
 * aponta para uma destas origens; sem origem, o valor aparece como pendente.
 */

export interface ArquivoOrigem {
  /** Identificador do arquivo no inventário; com ele, o painel oferece "Abrir arquivo". */
  id?: string;
  /** Caminho mostrado ao usuário (relativo à pasta da oportunidade). */
  caminho: string;
}

interface Base {
  titulo: string;
  valor: string;
  /** Data da extração (ISO), para o rodapé "extraído em". */
  extraidoEm?: string | null;
}

/** Valor da planilha de custo: arquivo, aba, célula e revisão. */
export interface OrigemPlanilha extends Base {
  tipo: 'planilha';
  arquivo: ArquivoOrigem;
  aba: string;
  celula: string;
  revisao: string;
}

/** Valor de documento: arquivo, seção ou cláusula, remessa ou revisão e o trecho citado. */
export interface OrigemDocumento extends Base {
  tipo: 'documento';
  arquivo: ArquivoOrigem;
  local: string;
  remessa?: string | null;
  trecho?: string | null;
}

/** Termo de um indicador calculado: o valor e a sua própria origem. */
export interface TermoCalculo {
  nome: string;
  valor: string;
  origem: Origem;
}

/** Indicador calculado: a fórmula e cada termo com valor e origem. */
export interface OrigemCalculada extends Base {
  tipo: 'calculado';
  formula: string;
  termos: TermoCalculo[];
}

/** Valor de API externa: fonte, ponto consultado e período. */
export interface OrigemApi extends Base {
  tipo: 'api';
  fonte: string;
  ponto: string;
  periodo: string;
}

export type Origem = OrigemPlanilha | OrigemDocumento | OrigemCalculada | OrigemApi;

export const ROTULO_TIPO: Record<Origem['tipo'], string> = {
  planilha: 'Planilha de custo',
  documento: 'Documento',
  calculado: 'Indicador calculado',
  api: 'API externa',
};

/** Resumo de uma linha da origem de um termo ("arquivo · aba!célula"). */
export function resumoOrigem(o: Origem): string {
  switch (o.tipo) {
    case 'planilha': return `${o.arquivo.caminho} · ${o.aba}!${o.celula}`;
    case 'documento': return `${o.arquivo.caminho} · ${o.local}`;
    case 'calculado': return o.formula;
    case 'api': return `${o.fonte} · ${o.ponto}`;
  }
}
