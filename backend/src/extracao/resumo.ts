import type { ExtracaoPlanilha, Ocorrencia } from '@rag-ofertas/planilhas';

/** Resumo de conferência da extração, mostrado na tela Planilha vigente (tarefa 5.1). */
export interface ResumoConferencia {
  linhas: { numero: number; tensao_kv: number | null; nome: string; extensao_km: number | null; fonte_extensao: string | null; origem: string | null }[];
  extensao_total_km: number | null;
  tensoes_kv: number[];
  /** Onde estão as linhas na aba Datos ("Datos!B6:B8"). */
  origem_linhas: string | null;
  abas: { previstas: number; lidas: number; ausentes: string[]; por_apelido: { oficial: string; real: string }[]; series: number[] };
  erros_formula: { total: number; por_aba: Record<string, number>; tipos: Record<string, number> };
  identificacao: { situacao: 'confere' | 'divergente' | 'sem_comparacao'; detalhes: string[] };
  extensao: { divergencias: { aba: string; celula: string | null; detalhe: string }[] };
  posicoes_divergentes: { aba: string; esperado: string | null; encontrado: string | null; detalhe: string }[];
  rotulos_ausentes: number;
  /** Avisos da extração (blocos do histograma vazios, pessoal indireto zerado, R{n} sem extensão). */
  avisos: string[];
  /** Riscos extraídos (Risk{n}). */
  riscos: number;
  recalculo: { modo: string | null; confirmavel: false; mensagem: string };
}

const contar = (lista: Ocorrencia[], chave: (o: Ocorrencia) => string) => {
  const m: Record<string, number> = {};
  for (const o of lista) m[chave(o)] = (m[chave(o)] ?? 0) + 1;
  return m;
};

export function resumirExtracao(x: ExtracaoPlanilha, comparouIdentificacao: boolean): ResumoConferencia {
  const oc = x.ocorrencias;
  const erros = oc.filter((o) => o.tipo === 'erro_formula');
  const ident = oc.filter((o) => o.tipo === 'identificacao_divergente');
  const km = x.linhas.every((l) => l.extensao_km != null) && x.linhas.length ? x.linhas.reduce((s, l) => s + l.extensao_km!, 0) : null;
  const refs = x.linhas.map((l) => l.origem.numero).filter(Boolean);
  const modo = x.modoCalculo;
  return {
    linhas: x.linhas.map((l) => ({ numero: l.numero, tensao_kv: l.tensao_kv, nome: l.nome, extensao_km: l.extensao_km, fonte_extensao: l.fonte_extensao, origem: l.origem.extensao_km ?? null })),
    extensao_total_km: km,
    tensoes_kv: [...new Set(x.linhas.map((l) => l.tensao_kv).filter((v): v is number => v != null))],
    origem_linhas: refs.length ? (refs.length > 1 ? `${refs[0]}:${refs[refs.length - 1].split('!')[1]}` : refs[0]) : null,
    abas: {
      previstas: x.abas.previstas.length, lidas: x.abas.lidas.length, ausentes: x.abas.ausentes, por_apelido: x.abas.porApelido,
      series: x.linhas.map((l) => l.numero),
    },
    erros_formula: { total: erros.length, por_aba: contar(erros, (o) => o.aba ?? '?'), tipos: contar(erros, (o) => o.encontrado ?? '?') },
    identificacao: {
      situacao: ident.length ? 'divergente' : comparouIdentificacao ? 'confere' : 'sem_comparacao',
      detalhes: ident.map((o) => o.detalhe),
    },
    extensao: { divergencias: oc.filter((o) => o.tipo === 'extensao_divergente').map((o) => ({ aba: o.aba ?? '', celula: o.celula ?? null, detalhe: o.detalhe })) },
    posicoes_divergentes: oc.filter((o) => o.tipo === 'posicao_divergente').map((o) => ({ aba: o.aba ?? '', esperado: o.esperado ?? null, encontrado: o.encontrado ?? null, detalhe: o.detalhe })),
    rotulos_ausentes: oc.filter((o) => o.tipo === 'rotulo_ausente').length,
    avisos: oc.filter((o) => o.tipo === 'aviso').map((o) => (o.aba && !o.detalhe.includes(o.aba) ? `${o.aba}: ${o.detalhe}` : o.detalhe)),
    riscos: x.itens.filter((i) => i.tabela === 'riscos').length,
    recalculo: {
      modo, confirmavel: false,
      mensagem: modo === 'manual'
        ? 'Cálculo manual no último salvamento: os valores podem estar defasados'
        : 'Não é possível confirmar · valores do último salvamento',
    },
  };
}
