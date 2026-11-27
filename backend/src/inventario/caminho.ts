/** Informações extraídas do caminho de um arquivo dentro da pasta da oportunidade (tarefas 3.3 e 3.5). */
import { revOf } from '@rag-ofertas/planilhas';
import type { Categoria } from './nome-pasta.js';

export type SituacaoArquivo = 'a_analisar' | 'analisado' | 'fora_da_analise' | 'apenas_nuvem';

export interface InfoCaminho {
  nome: string;
  extensao: string;
  /** Primeira pasta abaixo da oportunidade, sem a numeração ("5 - Proposta Entregue" → "Proposta Entregue"). */
  secao: string | null;
  /** Data da remessa ou entrega, no formato AAAA-MM-DD, lida da primeira pasta com data. */
  remessaData: string | null;
  /** Revisão ("R1"), lida das pastas e, na falta, do nome do arquivo. */
  revisao: string | null;
}

/** Remove a numeração inicial: "5 - Proposta Entregue", "1- Documentos", "5.4 - 03.06.2026 R1", "2.1 Planilha". */
export function semNumeracao(pasta: string): string {
  return pasta.replace(/^\s*\d+(?:\.\d+)*\s*(?:-\s*)?/, '').replace(/\s+/g, ' ').trim() || pasta.trim();
}

const DATA_RE = /(?:^|[^\d])(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})(?!\d)/;
const REV_RE = /(?:^|[\s_\-(.])R(\d{1,2})(?=$|[\s_\-).])/i;

export function dataDaPasta(pasta: string): string | null {
  const m = DATA_RE.exec(pasta);
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3];
  if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCDate() !== d) return null; // 31/04 e afins
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function revisaoDaPasta(pasta: string): string | null {
  const m = REV_RE.exec(pasta);
  return m ? `R${+m[1]}` : null;
}

/** @param caminho caminho relativo à pasta da oportunidade, com "/" como separador */
export function lerCaminho(caminho: string): InfoCaminho {
  const segs = caminho.split('/').filter(Boolean);
  const nome = segs[segs.length - 1] ?? caminho;
  const pastas = segs.slice(0, -1);
  const ponto = nome.lastIndexOf('.');
  const extensao = ponto > 0 ? nome.slice(ponto + 1).toLowerCase() : '';
  let remessaData: string | null = null;
  let revisao: string | null = null;
  // A data e a revisão vêm das pastas abaixo da seção (a pasta da remessa ou da entrega).
  for (const p of pastas.slice(1)) {
    remessaData ??= dataDaPasta(p);
    revisao ??= revisaoDaPasta(p);
    if (remessaData && revisao) break;
  }
  if (!revisao && extensao) {
    const r = revOf(nome);
    if (r >= 0) revisao = `R${r}`;
  }
  return { nome, extensao, secao: pastas.length ? semNumeracao(pastas[0]) : null, remessaData, revisao };
}

/** Arquivos nativos do Google Drive: o conteúdo existe só na nuvem e o arquivo local é um atalho. */
export const EXT_NUVEM = new Set(['gdoc', 'gsheet', 'gslides', 'gform', 'gdraw', 'gmap', 'gsite', 'gjam', 'gtable', 'gscript']);
/** Arquivos inventariados mas fora da análise de conteúdo. */
export const EXT_FORA = new Set(['dwg']);

/** Situação inicial de um arquivo pela extensão (tarefa 3.5). */
export function situacaoInicial(extensao: string): Exclude<SituacaoArquivo, 'analisado'> {
  if (EXT_FORA.has(extensao)) return 'fora_da_analise';
  if (EXT_NUVEM.has(extensao)) return 'apenas_nuvem';
  return 'a_analisar';
}

/** Arquivos de sistema e temporários, que não fazem parte das propostas e não são inventariados. */
export function ignorarArquivo(nome: string): boolean {
  return /^(desktop\.ini|thumbs\.db|\.ds_store)$/i.test(nome) || nome.startsWith('~$');
}

export const ESTUDO_CUSTO_RE = /estudos? de custo/i;

/**
 * Escopo do estudo de custo: nos estudos de leilão, a subpasta do lote dentro da seção
 * de estudo de custo ("4 - Estudo de Custo/Lote 04/…" → "Lote 04"); nas demais, ''.
 * Devolve null se o arquivo não está na seção de estudo de custo.
 */
export function escopoCusto(caminho: string, categoria: Categoria): string | null {
  const segs = caminho.split('/').filter(Boolean);
  if (segs.length < 2 || !ESTUDO_CUSTO_RE.test(segs[0])) return null;
  if (categoria !== 'estudo_leilao') return '';
  return segs.length >= 3 ? segs[1].trim() : '';
}
