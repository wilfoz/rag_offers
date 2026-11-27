import type { Oportunidade, Reidi, SituacaoAnalise, VigenteResumo } from './api/tipos';

const FUSO = 'America/Sao_Paulo';
const dataFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: FUSO });
const dataHoraFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: FUSO });
const numFmt = new Intl.NumberFormat('pt-BR');

export const data = (iso: string | null | undefined) => (iso ? dataFmt.format(new Date(iso)) : '');
export const dataHora = (iso: string | null | undefined) => (iso ? dataHoraFmt.format(new Date(iso)) : '');
/** Data sem hora (AAAA-MM-DD), sem conversão de fuso. */
export const dataSimples = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
export const numero = (n: number) => numFmt.format(n);

export function tamanho(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  if (bytes >= 1e3) return `${Math.round(bytes / 1e3).toLocaleString('pt-BR')} kB`;
  return `${bytes} B`;
}

export const ROTULO_ANALISE: Record<SituacaoAnalise, string> = {
  nao_analisada: 'Não analisada',
  em_analise: 'Em análise',
  com_alteracoes: 'Com alterações',
  analisada: 'Analisada',
};

export const rotuloReidi = (r: Reidi | null) => (r === 'com_reidi' ? 'com REIDI' : r === 'sem_reidi' ? 'sem REIDI' : 'REIDI não indicado');
export const rotuloEscopo = (e: string) => e || 'Escopo único';

/** "2026-050 · ENGIE" ou "004-2026 · Estudo de leilão". */
export function identificacao(o: Pick<Oportunidade, 'codigo' | 'cliente' | 'categoria' | 'pasta'>): string {
  if (o.categoria === 'estudo_leilao') return `${o.codigo} · Estudo de leilão`;
  if (o.categoria === 'fora_do_padrao') return o.codigo ? `${o.codigo} · ${o.pasta}` : o.pasta;
  return `${o.codigo} · ${o.cliente}`;
}

/** Cabeçalho: código, tipo, cliente e empreendimento (o que houver). */
export function identificacaoCompleta(o: Pick<Oportunidade, 'codigo' | 'tipo' | 'cliente' | 'empreendimento' | 'categoria' | 'pasta'>): string {
  if (o.categoria === 'estudo_leilao') return `${o.codigo} · Estudo de leilão`;
  const partes = [o.codigo, o.tipo, o.cliente, o.empreendimento].filter(Boolean);
  return partes.length ? partes.join(' · ') : o.pasta;
}

export function resumoVigente(v: VigenteResumo[], escopo?: string): string | null {
  const vig = v.filter((x) => x.papel === 'vigente' && (escopo === undefined || x.escopo === escopo));
  if (!vig.length) return null;
  return vig.map((x) => `${x.escopo ? `${x.escopo}: ` : ''}${x.revisao ?? 'revisão não identificada'} · ${rotuloReidi(x.reidi)}`).join(' · ');
}
