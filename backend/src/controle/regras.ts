// Regras do Controle de Ofertas (add-offer-control-import, tarefas 2.1 a 2.3): ligação dos registros às
// oportunidades e aos lotes dos estudos de leilão, revisão vigente e classificação do resultado.
import { normalizarRotulo } from '@rag-ofertas/planilhas';

export type Resultado = 'ganha' | 'perdida' | 'encerrada' | 'em_andamento';

const ENCERRADAS = new Set(['DESESTIMADA', 'DESCARTADA', 'ANULADA', 'PROYECTO PARALIZADO']);

/** Resultado pela situação do registro vigente (decisão de 28/11/2026: quatro classes). */
export function classificarResultado(situacao: string | null): Resultado {
  const s = normalizarRotulo(situacao ?? '');
  if (s === 'PRESENTADA CONTRATADA') return 'ganha';
  if (s === 'DENEGADA') return 'perdida';
  if (ENCERRADAS.has(s)) return 'encerrada';
  return 'em_andamento';
}

/** O mínimo de um registro que as regras usam. */
export interface RegistroRegra {
  id: string;
  ano: number;
  codigo_numero: number | null;
  cliente: string | null;
  projeto: string | null;
  data_entrega: string | null;
  situacao: string | null;
  filtro: number | null;
  linha: number;
}

export interface OportunidadeRegra {
  id: string;
  pasta: string;
  categoria: string;
  codigo: string | null;
  /** Lotes (escopos da seção de estudo de custo) dos estudos de leilão. */
  escopos: string[];
}

export interface Ligacao { oportunidadeId: string; escopo: string }
export interface LoteAmbiguo { oportunidadeId: string; escopo: string; codigos: string[] }

/** Ordem cronológica: data de entrega (sem data por último) e, na mesma data, a linha da planilha. */
export const ordemCronologica = (a: RegistroRegra, b: RegistroRegra) =>
  (a.data_entrega ?? '9999').localeCompare(b.data_entrega ?? '9999') || a.linha - b.linha;

/** Número e cliente de um lote a partir do nome da subpasta ("Lote 02 (AXIA)" → 2, "AXIA"). */
export function lerLote(escopo: string): { lote: number | null; cliente: string | null } {
  const m = /lote\s*0*(\d+)/i.exec(escopo);
  const c = /\(([^)]+)\)/.exec(escopo);
  return { lote: m ? Number(m[1]) : null, cliente: c ? c[1].trim() : null };
}

/**
 * Registros de um lote de estudo de leilão `NNN-AAAA`: do ano AAAA, com o projeto citando "Leilão NNN/AAAA"
 * (também "Leillão") e o número do lote; com cliente na subpasta, o cliente do registro precisa contê-lo.
 */
export function candidatosDoLote<R extends RegistroRegra>(registros: R[], pasta: string, escopo: string): R[] {
  const m = /^(\d{3})-(\d{4})$/.exec(pasta);
  const { lote, cliente } = lerLote(escopo);
  if (!m || lote == null) return [];
  const [, num, ano] = m;
  const reLeilao = new RegExp(`LEIL+AO\\s*0*${Number(num)}\\s*[/-]\\s*${ano}`);
  const reLote = new RegExp(`LOTE\\s*0*${lote}(?!\\d)`);
  const cli = cliente ? normalizarRotulo(cliente) : null;
  return registros.filter((r) => {
    if (r.ano !== Number(ano)) return false;
    const p = normalizarRotulo(r.projeto ?? '');
    if (!reLeilao.test(p) || !reLote.test(p)) return false;
    return !cli || normalizarRotulo(r.cliente ?? '').includes(cli);
  });
}

/** Liga os registros às oportunidades e lotes; devolve as ligações e os lotes ambíguos. */
export function ligar<R extends RegistroRegra>(registros: R[], oportunidades: OportunidadeRegra[]) {
  const ligacoes = new Map<string, Ligacao>();
  const ambiguos: LoteAmbiguo[] = [];
  const lotesSemRegistro: { oportunidadeId: string; escopo: string }[] = [];
  // Propostas AAAA-NNN: ano e número base do código.
  const porCodigo = new Map(oportunidades.filter((o) => o.categoria !== 'estudo_leilao' && o.codigo).map((o) => [o.codigo!, o.id]));
  for (const r of registros) {
    if (r.codigo_numero == null) continue;
    const op = porCodigo.get(`${r.ano}-${String(r.codigo_numero).padStart(3, '0')}`);
    if (op) ligacoes.set(r.id, { oportunidadeId: op, escopo: '' });
  }
  // Estudos de leilão NNN-AAAA: um código do controle por lote.
  for (const o of oportunidades.filter((x) => x.categoria === 'estudo_leilao')) {
    for (const escopo of o.escopos) {
      if (lerLote(escopo).lote == null) continue;
      const cand = candidatosDoLote(registros, o.pasta, escopo);
      const codigos = [...new Set(cand.map((r) => `${r.ano}-${String(r.codigo_numero ?? '?').padStart(3, '0')}`))];
      if (!codigos.length) { lotesSemRegistro.push({ oportunidadeId: o.id, escopo }); continue; }
      if (codigos.length > 1) { ambiguos.push({ oportunidadeId: o.id, escopo, codigos }); continue; }
      for (const r of cand) if (!ligacoes.has(r.id)) ligacoes.set(r.id, { oportunidadeId: o.id, escopo });
    }
  }
  return { ligacoes, ambiguos, lotesSemRegistro };
}

/**
 * Revisão vigente: o registro com FILTRO = 1; com mais de um, o de data mais recente (e o último da planilha);
 * sem nenhum, o mais recente. Devolve também o motivo quando a marcação da planilha não basta.
 */
export function revisaoVigente<R extends RegistroRegra>(registros: R[]): { vigente: R | null; aviso: string | null } {
  if (!registros.length) return { vigente: null, aviso: null };
  const ord = [...registros].sort(ordemCronologica);
  const marcados = ord.filter((r) => r.filtro === 1);
  if (marcados.length === 1) return { vigente: marcados[0], aviso: null };
  if (marcados.length > 1) {
    return { vigente: marcados[marcados.length - 1], aviso: `${marcados.length} revisões marcadas como vigentes (FILTRO = 1); vale a mais recente` };
  }
  return { vigente: ord[ord.length - 1], aviso: 'Nenhuma revisão marcada como vigente (FILTRO = 1); vale a mais recente' };
}
