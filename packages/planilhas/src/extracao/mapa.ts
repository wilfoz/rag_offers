// Formato do mapa declarativo de extração (add-cost-workbook-extraction, tarefa 1.1).
// O mapa (mapas/calculo-lt.json) diz, para cada aba, onde estão os rótulos e as colunas dos valores.
// Os rótulos são procurados na coluna indicada; o endereço esperado serve só como verificação:
// se o rótulo estiver em outra linha, o valor é lido pela posição do rótulo e a diferença é registrada.

/** Um rótulo de referência dentro da aba. */
export interface Ancora {
  /** Texto (ou alternativas) com que a célula começa; sem acento, maiúscula ou espaço extra que importe. */
  rotulo: string | string[];
  /** Coluna em que o rótulo é procurado (letra). Sem ela, qualquer coluna. */
  coluna?: string;
  /** Exige o texto inteiro, e não só o começo. */
  exato?: boolean;
  /** Linhas a somar à linha do rótulo (por exemplo, -2 para a linha de datas acima do título). */
  deslocamento?: number;
  /** Procura só abaixo deste rótulo (por exemplo, o bloco CONSOLIDADO da aba BDI). */
  apos?: Omit<Ancora, 'apos' | 'deslocamento'>;
  /** Endereço em que o rótulo costuma estar, para verificação (por exemplo "C57"). */
  endereco?: string;
}

export type TipoValor = 'numero' | 'texto' | 'data';

/** Um valor único, ao lado de um rótulo. */
export interface DefCampo extends Ancora {
  chave: string;
  /** Coluna do valor (letra). Sem ela, o primeiro valor à direita do rótulo, até 20 colunas. */
  valor?: string;
  tipo?: TipoValor;
  unidade?: string;
  descricao?: string;
}

/** Linhas entre duas âncoras, uma por item (grupos de custo, atividades, itens do desembolso). */
export interface DefTabela {
  chave: string;
  inicio: Ancora;
  /** Última linha da tabela. Sem ela, até `maxLinhas` linhas ou o fim da área lida. */
  fim?: Ancora;
  maxLinhas?: number;
  /** Coluna(s) do nome do item; vale a primeira preenchida. */
  colunaRotulo: string | string[];
  /** Campo → coluna (letra). */
  colunas: Record<string, string>;
  /** Campos de texto (os demais são números). */
  textos?: string[];
  /** Linhas que abrem uma seção (por exemplo SUMINISTROS, SERVICIOS). */
  secoes?: { coluna: string; rotulos?: string[] };
  /** Rótulos de subtotal e de total (começo do texto). */
  subtotais?: string[];
  totais?: string[];
  /** Linha de grupo: a coluna indicada está vazia. O nível do grupo vem do código. */
  grupos?: { colunaVazia: string; colunaCodigo?: string; codigosNivel1?: string[] };
  /** Séries mensais na mesma linha (desembolso): colunas a partir de `colunaInicial` com número de mês no cabeçalho. */
  meses?: DefMeses;
}

/** Cabeçalho de meses: uma linha com o número do mês e outra com a data. */
export interface DefMeses {
  /** Linha com os números dos meses (1, 2, 3…). */
  numeros?: Ancora;
  /** Linha com as datas (número de série do Excel). */
  datas: Ancora;
  colunaInicial: string;
  /** Máximo de meses lidos. */
  maxMeses?: number;
}

/** Uma linha por LT, com o número da linha numa coluna (abas Datos, Torres, Conductores…). */
export interface DefTabelaPorLinha {
  chave: string;
  cabecalho: Ancora;
  /** Coluna com o número da linha (1, 2, 3…). As linhas são consecutivas a partir de 1. */
  colunaLinha: string;
  /** Campo → coluna (letra), com nome fixo. */
  colunas?: Record<string, string>;
  textos?: string[];
  /** Colunas cujo nome está no cabeçalho (tipos de cabo, classes de acesso…). */
  colunasNomeadas?: {
    de: string;
    ate: string;
    /** Linha do nome, relativa ao cabeçalho. */
    linhaNome: number;
    /** Linha do grupo (por exemplo ACERO, ALUMINIO, OPGW), relativa ao cabeçalho; vale o último grupo à esquerda. */
    linhaGrupo?: number;
    prefixo: string;
    unidade?: string;
  }[];
}

/** Colunas por LT (ou por item nomeado) e linhas por rótulo (abas K, Precip, Travesias, Canteiros). */
export interface DefMatriz {
  chave: string;
  cabecalho: Ancora;
  /** Como reconhecer as colunas no cabeçalho: pelo número da LT ou por um texto (nome do item). */
  colunas: 'numeroLinha' | 'texto';
  aPartirDaColuna?: string;
  /** Coluna de resumo do projeto (aba K). */
  resumo?: string;
  /** Campo → deslocamento a partir da coluna do cabeçalho. Sem ele, o valor está na própria coluna. */
  subcolunas?: Record<string, number>;
  /** Linhas por rótulo. */
  rotulos?: (Ancora & { chave: string })[];
  /** Linhas a uma distância fixa do cabeçalho. */
  fixas?: { chave: string; deslocamento: number }[];
  /** Lista de linhas consecutivas com um índice numérico (meses, travessias). */
  lista?: { deslocamento: number; colunaIndice: string; colunaRotulo?: string };
  /** Coluna dos rótulos das linhas, para `rotulos`. */
  colunaRotulo?: string;
  tipo?: TipoValor;
}

/** Blocos mensais (histograma): títulos numa coluna e itens abaixo de cada título. */
export interface DefSerieMensal {
  chave: string;
  meses: DefMeses;
  colunaTitulo: string;
  colunaRotulo: string;
  colunaCodigo?: string;
  blocos: { chave: string; titulo: string }[];
  unidade: string;
  /** Série de total por mês: soma dos blocos indicados (ou, se eles não existirem, dos alternativos). */
  total?: { chave: string; nome: string; blocos: string[]; alternativa?: string[] };
  /** Registra aviso quando o título do bloco existe, mas nenhum item tem quantidade. */
  avisarBlocosVazios?: boolean;
  /** Compara o bloco de pessoal indireto com a quantidade de cargos de outra aba (Indirectos). */
  conferirIndiretos?: { aba: string; cabecalho: Ancora; colunaQuantidade: string; bloco: string };
}

export type Categoria = 'identificacao' | 'linhas' | 'resumo' | 'servicos' | 'cronograma' | 'histograma' | 'desembolso' | 'financeiro' | 'equipes' | 'engenharia' | 'riscos';

export type Extrator = 'cronograma' | 'equipes' | 'solos' | 'cadeias';

export interface DefAba {
  /** Nome da lista oficial; `{n}` nas séries por linha (CR{n}, S{n}…). */
  aba: string;
  /** Grafias alternativas encontradas nas planilhas. */
  apelidos?: string[];
  categoria: Categoria;
  descricao: string;
  /** Falta da aba torna a extração inútil (Datos, RT). As demais faltas são registradas e a extração segue. */
  obrigatoria?: boolean;
  limites: { linhas: number; colunas: number };
  /** "fluxo": a aba é lida linha a linha, sem carregá-la inteira (DesEquipos). */
  leitura?: 'memoria' | 'fluxo';
  campos?: DefCampo[];
  tabelas?: DefTabela[];
  tabelasPorLinha?: DefTabelaPorLinha[];
  matrizes?: DefMatriz[];
  seriesMensais?: DefSerieMensal[];
  extrator?: Extrator;
  parametros?: Record<string, unknown>;
}

export interface MapaExtracao {
  modelo: string;
  versao: string;
  descricao: string;
  /** Séries por linha associadas a cada LT (CR, S, H, Risk, R, D). */
  series: string[];
  /** Máximo de linhas (LT ou trecho) por planilha. */
  maxLinhas: number;
  abas: DefAba[];
}

/** Nome da aba de uma série para a linha n: "CR{n}" → "CR3". */
export const nomeSerie = (aba: string, n: number): string => aba.replace('{n}', String(n));
export const ehSerie = (aba: string): boolean => aba.includes('{n}');

/** Verifica a coerência do mapa; devolve a lista de problemas (vazia quando o mapa está bom). */
export function validarMapa(m: MapaExtracao): string[] {
  const erros: string[] = [];
  const letra = /^[A-Z]{1,3}$/;
  const endereco = /^[A-Z]{1,3}\d+$/;
  const vistos = new Set<string>();
  const ancora = (onde: string, a: Ancora | undefined) => {
    if (!a) return;
    if (!a.rotulo || (Array.isArray(a.rotulo) && !a.rotulo.length)) erros.push(`${onde}: âncora sem rótulo`);
    if (a.coluna && !letra.test(a.coluna)) erros.push(`${onde}: coluna inválida ${a.coluna}`);
    if (a.endereco && !endereco.test(a.endereco)) erros.push(`${onde}: endereço inválido ${a.endereco}`);
    if (a.apos) ancora(`${onde} (após)`, a.apos);
  };
  const colunas = (onde: string, c: Record<string, string> | undefined) => {
    for (const [k, v] of Object.entries(c ?? {})) if (!letra.test(v)) erros.push(`${onde}.${k}: coluna inválida ${v}`);
  };
  for (const a of m.abas) {
    const id = a.aba;
    if (vistos.has(id)) erros.push(`aba repetida: ${id}`);
    vistos.add(id);
    if (!a.limites || a.limites.linhas <= 0 || a.limites.colunas <= 0) erros.push(`${id}: limites inválidos`);
    const chaves = new Set<string>();
    for (const c of a.campos ?? []) {
      if (chaves.has(c.chave)) erros.push(`${id}: campo repetido ${c.chave}`);
      chaves.add(c.chave);
      ancora(`${id}.${c.chave}`, c);
      if (c.valor && !letra.test(c.valor)) erros.push(`${id}.${c.chave}: coluna do valor inválida ${c.valor}`);
    }
    for (const t of a.tabelas ?? []) { ancora(`${id}.${t.chave}.inicio`, t.inicio); ancora(`${id}.${t.chave}.fim`, t.fim); colunas(`${id}.${t.chave}`, t.colunas); }
    for (const t of a.tabelasPorLinha ?? []) { ancora(`${id}.${t.chave}`, t.cabecalho); colunas(`${id}.${t.chave}`, t.colunas); }
    for (const t of a.matrizes ?? []) { ancora(`${id}.${t.chave}`, t.cabecalho); for (const r of t.rotulos ?? []) ancora(`${id}.${t.chave}.${r.chave}`, r); }
    for (const s of a.seriesMensais ?? []) ancora(`${id}.${s.chave}.datas`, s.meses.datas);
  }
  for (const s of m.series) if (!m.abas.some((a) => a.aba === `${s}{n}`)) erros.push(`série sem aba no mapa: ${s}{n}`);
  return erros;
}
