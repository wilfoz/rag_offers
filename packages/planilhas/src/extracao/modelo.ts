// Resultado da extração de uma planilha de custo. Todo valor leva a sua origem ("Aba!D42") e, quando a
// célula tem erro de fórmula, o valor fica nulo e o tipo do erro é registrado (nunca vira zero).
import type { Categoria } from './mapa';

export type Valor = number | string | null;

export type TipoOcorrencia =
  | 'erro_formula'          // célula mapeada com #REF!, #N/A…
  | 'aba_ausente'           // aba prevista no mapa que não existe na planilha
  | 'aba_por_apelido'       // aba encontrada por uma grafia alternativa
  | 'rotulo_ausente'        // rótulo do mapa não encontrado na aba
  | 'posicao_divergente'    // rótulo encontrado em outro endereço (valor lido pela posição do rótulo)
  | 'extensao_divergente'   // extensão de R{n} diferente da extensão de Datos
  | 'identificacao_divergente' // cliente de Info&Cond diferente do cliente da pasta
  | 'aviso';

export interface Ocorrencia {
  tipo: TipoOcorrencia;
  aba: string | null;
  celula?: string;
  detalhe: string;
  esperado?: string;
  encontrado?: string;
}

/** Um valor único (campo de uma aba, coeficiente de K por linha…). */
export interface Indicador {
  categoria: Categoria;
  /** Aba como na lista oficial ("R{n}" vira "R2"; "Condutores" fica "Condutores"). */
  aba: string;
  linha: number | null;
  grupo: string;
  chave: string;
  valor: Valor;
  unidade?: string;
  origem: string | null;
  erro?: string;
}

/** Uma linha de tabela (grupo de custo de RT/R{n}, atividade de S{n}, item do desembolso de DT/D{n}). */
export interface ItemTabela {
  categoria: Categoria;
  aba: string;
  linha: number | null;
  tabela: string;
  ordem: number;
  secao: string | null;
  tipo: 'item' | 'grupo' | 'subtotal' | 'total' | 'secao';
  nome: string;
  /** Grupos acima do item (S{n}: grupo de nível 1 e subgrupos pelo código). */
  grupo: string | null;
  subgrupo: string | null;
  valores: Record<string, Valor>;
  origem: Record<string, string>;
  erros?: Record<string, string>;
  /** Frações mensais (desembolso), com o número do mês e a data da planilha. */
  meses?: ValorMensal[];
  /** Intervalo de origem das frações mensais ("DT!M43:CH43"). */
  origemMeses?: string;
}

export interface ValorMensal { numero: number | null; data: string | null; valor: number | null; erro?: string }

export interface LinhaProjeto {
  numero: number;
  tensao_kv: number | null;
  nome: string;
  /** Extensão oficial: a de R{n}; sem ela, a de Datos (decisão de 28/11/2026). */
  extensao_km: number | null;
  /** Extensão da aba Datos, para conferência. */
  extensao_datos_km: number | null;
  /** Aba de onde veio a extensão oficial (R{n} ou Datos). */
  fonte_extensao: string | null;
  ufs: { uf: string; fracao: number | null }[];
  /** Abas da série de cada linha (CR → CR1…), null quando a aba não existe. */
  abas: Record<string, string | null>;
  origem: Record<string, string>;
}

export interface AtividadeCronograma {
  aba: string;
  linha: number;
  ordem: number;
  secao: string;
  grupo: string;
  subgrupo: string;
  nome: string;
  unidade: string;
  quantidade: number;
  equipes: number;
  mes_inicio: number | null;
  mes_fim: number | null;
  origem: Record<string, string>;
}

export interface SerieHistograma {
  aba: string;
  linha: number | null;
  bloco: string;
  ordem: number;
  codigo: string | null;
  nome: string;
  unidade: string;
  meses: ValorMensal[];
  /** Intervalo de origem da série ("HT!D7:BK7"); o mês i está na coluna inicial + i. */
  origem: string;
  origemNome: string;
}

export interface ItemEquipe {
  tipo: 'mao_de_obra' | 'equipamento' | 'custo_fixo';
  ordem: number;
  codigo: number | null;
  nome: string;
  quantidade: number | null;
  valores: Record<string, Valor>;
  origem: Record<string, string>;
  erros?: Record<string, string>;
}

export interface Equipe {
  numero: number;
  descricao: string;
  pessoas: number;
  cargos: number;
  origem: Record<string, string>;
  itens: ItemEquipe[];
}

export interface DadoTecnico {
  aba: string;
  linha: number | null;
  grupo: string;
  chave: string;
  valor: Valor;
  unidade?: string;
  origem: string | null;
  erro?: string;
}

export interface ResumoAbas {
  previstas: string[];
  lidas: string[];
  ausentes: string[];
  porApelido: { oficial: string; real: string }[];
}

export interface ExtracaoPlanilha {
  mapa: { modelo: string; versao: string };
  abasNoArquivo: number;
  /** Modo de cálculo gravado no arquivo; "manual" indica risco de valores defasados. */
  modoCalculo: string | null;
  linhas: LinhaProjeto[];
  campos: Indicador[];
  itens: ItemTabela[];
  cronograma: AtividadeCronograma[];
  histograma: SerieHistograma[];
  equipes: Equipe[];
  dadosTecnicos: DadoTecnico[];
  abas: ResumoAbas;
  ocorrencias: Ocorrencia[];
  duracaoMs: number;
}
