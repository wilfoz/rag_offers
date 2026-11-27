/** Formatos devolvidos pela API (backend/src/inventario). */

export type Categoria = 'proposta' | 'estudo_leilao' | 'fora_do_padrao';
export type SituacaoAnalise = 'nao_analisada' | 'em_analise' | 'com_alteracoes' | 'analisada';
export type EstadoArquivo = 'novo' | 'inalterado' | 'alterado' | 'removido';
export type SituacaoArquivo = 'a_analisar' | 'analisado' | 'fora_da_analise' | 'apenas_nuvem';
export type Reidi = 'com_reidi' | 'sem_reidi';
export type SituacaoTarefa = 'pendente' | 'em_execucao' | 'concluida' | 'falhou' | 'cancelada';

export interface Inventario {
  id: string;
  situacao: 'em_andamento' | 'concluido' | 'falhou';
  iniciado_em: string;
  concluido_em: string | null;
  oportunidades: number;
  arquivos: number;
  novos: number;
  alterados: number;
  inalterados: number;
  removidos: number;
  fora_da_analise: number;
  apenas_nuvem: number;
  encaminhados: number;
  erros: { caminho: string; erro: string }[];
  erro: string | null;
}

export interface TarefaResumo {
  id: string;
  tipo?: string;
  situacao: SituacaoTarefa;
  tentativas: number;
  erro: string | null;
  criada_em: string;
  iniciada_em: string | null;
}

export interface PastaRaiz {
  id: string;
  caminho: string;
  nome: string;
  somente_leitura: boolean;
  registrada_em: string;
  oportunidades: number;
  ultimo_inventario: Inventario | null;
  ultima_tarefa: TarefaResumo | null;
}

export interface VigenteResumo {
  escopo: string;
  papel: 'vigente' | 'variante';
  reidi: Reidi | null;
  arquivoId: string;
  nome: string;
  revisao: string | null;
}

export interface Oportunidade {
  id: string;
  pasta: string;
  categoria: Categoria;
  codigo: string | null;
  tipo: string | null;
  cliente: string | null;
  empreendimento: string | null;
  pasta_raiz_id: string;
  pasta_raiz: string;
  arquivos: number;
  analisados: number;
  a_analisar: number;
  alterados_pendentes: number;
  fora_da_analise: number;
  apenas_nuvem: number;
  ultima_analise: string | null;
  em_execucao: number;
  vigentes: VigenteResumo[];
  situacao_analise: SituacaoAnalise;
  /** Versões da planilha de custo encontradas, somando os escopos. */
  versoes_custo: number;
}

export interface Arquivo {
  id: string;
  caminho: string;
  nome: string;
  extensao: string;
  tamanho: number;
  modificado_em: string;
  secao: string | null;
  remessa_data: string | null;
  revisao: string | null;
  estado: EstadoArquivo;
  situacao: SituacaoArquivo;
  analisado_em: string | null;
}

export interface VersaoCusto {
  id: string;
  caminho: string;
  nome: string;
  tamanho: number;
  modificado_em: string;
  revisao: string | null;
  pasta: string;
  superada: boolean;
  referencia: boolean;
}

export interface EscopoCusto {
  /** '' nas oportunidades comuns; nos estudos de leilão, a subpasta do lote. */
  escopo: string;
  versoes: VersaoCusto[];
  indicacao: VigenteResumo[];
}

export interface EstudoCusto {
  oportunidade: Oportunidade;
  escopos: EscopoCusto[];
}

export interface IndicacaoVigente {
  escopo: string;
  vigente: { arquivoId: string; reidi: Reidi | null };
  variante?: { arquivoId: string; reidi: Reidi } | null;
}
