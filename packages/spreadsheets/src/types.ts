/** Registro de oferta (uma planilha de cálculo, última revisão) */
export interface Oferta {
  key: string;            // pasta da oferta + série da planilha
  cod: string;            // 2026-062 | 004-2026
  org: string;            // Privado | Leilão 004/2026
  tg: 'LT' | 'HV' | 'BESS';
  tipo: string;           // LT | BESS + HV | ...
  cli: string;
  proj: string;
  lt: string;             // descrição da LT
  kv: number | null;
  rev: number;
  nrev: number;
  km: number | null;
  torres: number | null;
  ton: number | null;
  meses: number | null;
  reidi: string | null;
  v: number | null;       // venda
  c: number | null;       // custo total
  epc: number | null;
  sup: number | null;
  serv: number | null;
  ind: number | null;
  exe: number | null;
  mg: number | null;
  bdi: number | null;
  k: number | null;
  cont: number | null;
  alvo: number | null;
  ok: boolean;
  st: string;
  arq: string;
  caminho: string | null;
  nat: Natureza;
  dt: string | null;      // data de entrega (última revisão) ISO
  dt0: string | null;
  dtsrc: string;
  mtime: string | null;      // dia de modificação da planilha (ISO)
  mtime_ts?: number | null;  // data e hora de modificação da planilha (ms); ausente em registros antigos
  atualizado: string;
}
export type Natureza = 'LT nova' | 'Manutenção / reforço';

/** Custos unitários por LT (aba Ratios coste) */
export interface Linha {
  key: string;
  nome: string;
  kv: number | null;
  km: number | null;
  tor: number | null;
  nat: Natureza;
  sup: number | null;
  civ: number | null;
  mon: number | null;
  lan: number | null;
}

/** Atividades do histograma de mão de obra (aba HT, "mano de obra por actividad") */
export type Atividade = 'ind' | 'pre' | 'civ' | 'mon' | 'lan' | 'com';
/** Histograma mensal de recursos de uma oferta: séries alinhadas a partir do mês `ini` (AAAA-MM) */
export interface Histograma {
  key: string;
  ini: string;
  mo: Record<Atividade, number[]>;   // pessoas por mês, por atividade
  eq: Record<string, number[]>;      // equipamentos por mês, por tipo
}

/** Atividade do cronograma de serviços (aba CRn): quantidade a executar e período das equipes alocadas */
export interface AtividadeCR {
  sec: string;            // seção (coluna B): PRELIMINARES, OBRAS CIVILES, MONTAJE DE TORRES, TENDIDO DE CABLES…
  grp: string;            // subgrupo (coluna C em maiúsculas): FUNDACIONES, MONTAJE DE TORRES AUTOPORTANTES…
  sub: string;            // título dentro do subgrupo (coluna C, só texto): "Fundaciones tipo pila", "Equipos generales"…
  nome: string;
  ud: string;
  qtd: number;            // quantidade a executar (coluna J)
  eq: number;             // equipes com período
  ini: number | null;     // início mais cedo das equipes (na escala da planilha)
  fim: number | null;     // fim mais tarde das equipes (inclusive)
}
/** Cronograma de serviços de uma LT (aba CRn) */
export interface ProducaoLT {
  key: string;            // chave da oferta
  lt: number;             // nº da LT (1…10), comum a Datos, CRn, Suelos e Linha.linha
  nome: string;
  kv: number | null;
  km: number | null;      // extensão (Longitud de línea)
  torres: number | null;  // torres totais
  ton: number | null;     // peso total de torres (t)
  escala: 'semana' | 'mes';
  diasUnid: number;       // dias úteis por unidade da escala (5,5 ou 22)
  ativ: AtividadeCR[];
  /** Avanço financeiro por macroatividade (colunas AR…CY da aba CRn); ausente em bases antigas */
  fin?: Partial<Record<Macro, CurvaFin>>;
  /** Data (ISO) da 1ª coluna do cronograma (AR3) */
  d0?: string | null;
}
/** Macroatividades do cronograma: PRELIMINARES, OBRAS CIVILES, MONTAJE DE TORRES, TENDIDO DE CABLES, COMISIONAMIENTO */
export type Macro = 'pre' | 'civ' | 'mon' | 'lan' | 'com';
/** Valores do cronograma financeiro (mil R$) de uma macroatividade: `v[0]` é a unidade `i0` (1 = coluna AR = M1/S1),
 *  até a última unidade com valor */
export interface CurvaFin { i0: number; v: number[] }
/** Linha da aba Suelos: torres de uma estrutura com um tipo de fundação num tipo de solo */
export interface SoloItem { solo: string; fund: string; estr: string; torres: number }
/** Distribuição de solos e UFs de uma LT (abas Suelos e Datos) */
export interface SolosLT {
  key: string;
  lt: number;
  ufs: { uf: string; f: number | null }[];   // Estado 1/Estado 2 com a fração da extensão
  itens: SoloItem[];
}

export interface Base {
  versao: number;
  fonte?: string;
  gerado_em: string;
  /** Data/hora (ISO) da publicação na pasta do painel no Drive */
  publicado_em?: string;
  /** Nome informado por quem publicou */
  publicado_por?: string;
  /** Campos da antiga "base local" do navegador (lidos só na migração) */
  salvo_em?: string;
  local?: boolean;
  ofertas: Oferta[];
  linhas: Linha[];
  histogramas?: Histograma[];
  /** Cronograma de serviços por LT (abas CRn); base antiga sem o campo → páginas pedem atualização */
  producao?: ProducaoLT[];
  /** Solos e UFs por LT (abas Suelos e Datos) */
  solos?: SolosLT[];
}

/** Oferta enriquecida para a interface (id numérico) */
export type OfertaUI = Oferta & { id: number };
export type LinhaUI = Linha & { oid: number; dt: string | null };

export interface Rota {
  cod: string;
  nome: string;
  kv: number;
  arquivo: string;
  torres: { n: string; lon: number; lat: number }[];
  tracado: [number, number][];
  km: number;
  vao_medio_m: number | null;
}
