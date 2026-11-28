import type { ConferenciaExtracao, ResumoConferencia } from '../api/tipos';
import type { OrigemPlanilha } from '../origem/origem';

/** Uma linha do bloco "Conferência da extração" (tela Planilha vigente). */
export interface LinhaConferencia {
  rotulo: string;
  texto?: string;
  tag?: { texto: string; classe: 'tag-accent' | 'tag-accent-2' | 'tag-neutral' };
  notas: string[];
  pendente?: boolean;
  origem?: OrigemPlanilha;
}

const km = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

/** "Datos!B6:B8" → { aba: "Datos", celula: "B6:B8" }. */
export function separarOrigem(ref: string): { aba: string; celula: string } {
  const i = ref.lastIndexOf('!');
  return i < 0 ? { aba: '', celula: ref } : { aba: ref.slice(0, i), celula: ref.slice(i + 1) };
}

/** Situação da extração para o cabeçalho do bloco. */
export function situacaoExtracao(c: ConferenciaExtracao | null): { texto: string; emAndamento: boolean; erro: string | null } {
  if (!c?.vigente) return { texto: 'Indique a planilha vigente para extrair', emAndamento: false, erro: null };
  const t = c.tarefa;
  if (t && (t.situacao === 'pendente' || t.situacao === 'em_execucao')) {
    return { texto: t.situacao === 'pendente' ? 'Extração na fila' : 'Extraindo a planilha…', emAndamento: true, erro: t.tentativas > 0 && t.erro ? t.erro : null };
  }
  const e = c.extracao;
  if (!e) return { texto: 'Planilha ainda não extraída', emAndamento: false, erro: null };
  if (e.situacao === 'falhou') return { texto: 'A última extração falhou', emAndamento: false, erro: e.erro };
  if (e.situacao === 'em_andamento') return { texto: 'Extraindo a planilha…', emAndamento: true, erro: null };
  return { texto: e.atual ? 'Extração da versão atual' : 'A planilha mudou depois da última extração', emAndamento: false, erro: null };
}

/** Linhas da conferência a partir do resumo gravado na extração. */
export function linhasConferencia(r: ResumoConferencia, arquivo: { id: string; caminho: string }, revisao: string, extraidoEm: string | null): LinhaConferencia[] {
  const out: LinhaConferencia[] = [];
  const n = r.linhas.length;
  const partes = [`${n} ${n === 1 ? 'linha' : 'linhas'}`];
  if (r.tensoes_kv.length) partes.push(`${r.tensoes_kv.join(' e ')} kV`);
  if (r.extensao_total_km != null) partes.push(`${km(r.extensao_total_km)} km`);
  const ol = r.origem_linhas ? separarOrigem(r.origem_linhas) : null;
  out.push({
    rotulo: 'Linhas encontradas',
    texto: n ? partes.join(' · ') : 'Nenhuma linha na aba Datos',
    pendente: !n,
    notas: r.linhas.map((l) => `${l.numero}. ${l.nome}${l.extensao_km != null ? ` · ${km(l.extensao_km)} km` : ''}`),
    ...(ol && n ? {
      origem: {
        tipo: 'planilha', titulo: 'Linhas do projeto', valor: partes.join(' · '), arquivo, aba: ol.aba, celula: ol.celula, revisao, extraidoEm,
      } satisfies OrigemPlanilha,
    } : {}),
  });

  const ser = r.abas.series;
  const notasAbas: string[] = [];
  if (r.abas.ausentes.length) notasAbas.push(`Ausentes: ${lista(r.abas.ausentes)} · as demais foram extraídas`);
  for (const a of r.abas.por_apelido) notasAbas.push(`${a.oficial} reconhecida pelo nome ${a.real}`);
  out.push({
    rotulo: 'Abas lidas',
    texto: `${r.abas.lidas} de ${r.abas.previstas} previstas${ser.length ? ` · séries ${ser.length === 1 ? ser[0] : `${ser[0]} a ${ser[ser.length - 1]}`}` : ''}`,
    ...(r.abas.ausentes.length ? { tag: { texto: `${r.abas.ausentes.length} ausente${r.abas.ausentes.length > 1 ? 's' : ''}`, classe: 'tag-accent-2' as const } } : {}),
    notas: notasAbas,
  });

  const ef = r.erros_formula;
  out.push(ef.total
    ? {
      rotulo: 'Erros de fórmula',
      tag: { texto: `${ef.total} ${ef.total === 1 ? 'célula' : 'células'}`, classe: 'tag-accent-2' },
      notas: [`${lista(Object.keys(ef.tipos))} em ${lista(Object.keys(ef.por_aba))} · gravadas como indisponíveis, não como zero`],
    }
    : { rotulo: 'Erros de fórmula', texto: 'Nenhum nas células lidas', notas: [] });

  const id = r.identificacao;
  out.push(id.situacao === 'divergente'
    ? { rotulo: 'Identificação', tag: { texto: 'Divergente', classe: 'tag-accent-2' }, notas: id.detalhes }
    : id.situacao === 'confere'
      ? { rotulo: 'Identificação', texto: 'Confere com a pasta', notas: [] }
      : { rotulo: 'Identificação', texto: 'Sem cliente na pasta para comparar · vale a identificação da pasta', pendente: true, notas: [] });

  out.push(r.extensao.divergencias.length
    ? { rotulo: 'Extensão', notas: r.extensao.divergencias.map((d) => d.detalhe), tag: { texto: 'Divergente', classe: 'tag-accent-2' } }
    : { rotulo: 'Extensão', texto: 'R{n} confere com Datos · usada a de R{n}', notas: [] });

  out.push(r.riscos
    ? { rotulo: 'Riscos', texto: `${r.riscos} ${r.riscos === 1 ? 'risco' : 'riscos'} em ${ser.length === 1 ? `Risk${ser[0]}` : `Risk${ser[0]} a Risk${ser[ser.length - 1]}`}`, notas: [] }
    : { rotulo: 'Riscos', texto: 'Nenhum risco lido', pendente: true, notas: [] });

  if (r.avisos?.length) out.push({ rotulo: 'Avisos', tag: { texto: `${r.avisos.length}`, classe: 'tag-accent-2' }, notas: r.avisos });

  if (r.posicoes_divergentes.length) {
    const abas = [...new Set(r.posicoes_divergentes.map((p) => p.aba))];
    out.push({
      rotulo: 'Posição dos rótulos',
      tag: { texto: `${r.posicoes_divergentes.length} fora do lugar`, classe: 'tag-neutral' },
      notas: [`Em ${lista(abas)} · valores lidos pela posição do rótulo`],
    });
  }

  out.push({ rotulo: 'Planilha recalculada', texto: r.recalculo.mensagem, pendente: true, notas: [] });
  return out;
}

/** Situação da carga inicial (base.json) para o escopo. */
export function notaCargaInicial(c: ConferenciaExtracao | null): string | null {
  const ci = c?.carga_inicial ?? [];
  if (!ci.length) return null;
  if (ci.every((x) => x.situacao === 'substituida')) return 'Os dados da carga inicial (base.json) foram substituídos por esta extração.';
  const erro = ci.some((x) => x.base_erro_calculo) ? ' A base marca esta planilha com erro de cálculo.' : '';
  return `Até a extração, valem os dados da carga inicial (base.json), lidos de ${lista(ci.map((x) => x.arquivo_nome))}.${erro}`;
}
