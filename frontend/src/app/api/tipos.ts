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

/* ---------- Extração da planilha de custo (add-cost-workbook-extraction) ---------- */

export type SituacaoExtracao = 'em_andamento' | 'concluida' | 'falhou' | 'substituida';

export interface ResumoConferencia {
  linhas: { numero: number; tensao_kv: number | null; nome: string; extensao_km: number | null; fonte_extensao: string | null; origem: string | null }[];
  extensao_total_km: number | null;
  tensoes_kv: number[];
  origem_linhas: string | null;
  abas: { previstas: number; lidas: number; ausentes: string[]; por_apelido: { oficial: string; real: string }[]; series: number[] };
  erros_formula: { total: number; por_aba: Record<string, number>; tipos: Record<string, number> };
  identificacao: { situacao: 'confere' | 'divergente' | 'sem_comparacao'; detalhes: string[] };
  extensao: { divergencias: { aba: string; celula: string | null; detalhe: string }[] };
  posicoes_divergentes: { aba: string; esperado: string | null; encontrado: string | null; detalhe: string }[];
  rotulos_ausentes: number;
  avisos: string[];
  riscos: number;
  recalculo: { modo: string | null; confirmavel: false; mensagem: string };
}

export interface ExtracaoConferida {
  id: string;
  situacao: SituacaoExtracao;
  arquivo_id: string;
  arquivo_nome: string;
  arquivo_caminho: string | null;
  arquivo_tamanho: number;
  arquivo_modificado_em: string;
  mapa_versao: string;
  iniciada_em: string;
  concluida_em: string | null;
  duracao_ms: number | null;
  erro: string | null;
  resumo: ResumoConferencia | null;
  /** A extração corresponde à versão atual do arquivo vigente. */
  atual: boolean;
}

export interface OcorrenciaExtracao {
  tipo: string;
  aba: string | null;
  celula: string | null;
  detalhe: string;
  esperado: string | null;
  encontrado: string | null;
}

export interface ConferenciaExtracao {
  escopo: string;
  vigente: VigenteResumo | null;
  extracao: ExtracaoConferida | null;
  tarefa: { id: string; situacao: SituacaoTarefa; tentativas: number; erro: string | null } | null;
  ocorrencias: OcorrenciaExtracao[];
  carga_inicial: { id: string; situacao: SituacaoExtracao; arquivo_nome: string; base_erro_calculo: boolean | null; substituida_em: string | null }[];
  historico: { id: string; situacao: SituacaoExtracao; arquivo_nome: string; concluida_em: string | null; erro: string | null }[];
}
