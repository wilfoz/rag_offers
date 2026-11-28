// Ligação dos registros às oportunidades e aos lotes dos estudos de leilão, e revisão vigente.
import { normalizeLabel } from '@rag-ofertas/spreadsheets';

/** O mínimo de um registro que as regras usam. */
export interface MatchableRecord {
  id: string;
  year: number;
  codeNumber: number | null;
  client: string | null;
  project: string | null;
  deliveryDate: string | null;
  status: string | null;
  currentFlag: number | null;
  rowNumber: number;
}

export interface MatchableOpportunity {
  id: string;
  folder: string;
  category: string;
  code: string | null;
  /** Lotes (escopos da seção de estudo de custo) dos estudos de leilão. */
  scopes: string[];
}

export interface RecordMatch { opportunityId: string; scope: string }
export interface AmbiguousLot { opportunityId: string; scope: string; codes: string[] }

/** Ordem cronológica: data de entrega (sem data por último) e, na mesma data, a linha da planilha. */
export const chronological = (a: MatchableRecord, b: MatchableRecord) =>
  (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999') || a.rowNumber - b.rowNumber;

/** Número e cliente de um lote a partir do nome da subpasta ("Lote 02 (AXIA)" → 2, "AXIA"). */
export function parseLot(scope: string): { lot: number | null; client: string | null } {
  const m = /lote\s*0*(\d+)/i.exec(scope);
  const c = /\(([^)]+)\)/.exec(scope);
  return { lot: m ? Number(m[1]) : null, client: c ? c[1].trim() : null };
}

/**
 * Registros de um lote de estudo de leilão `NNN-AAAA`: do ano AAAA, com o projeto citando "Leilão NNN/AAAA"
 * (também "Leillão") e o número do lote; com cliente na subpasta, o cliente do registro precisa contê-lo.
 */
export function auctionLotCandidates<R extends MatchableRecord>(records: R[], folder: string, scope: string): R[] {
  const m = /^(\d{3})-(\d{4})$/.exec(folder);
  const { lot, client } = parseLot(scope);
  if (!m || lot == null) return [];
  const [, auction, year] = m;
  const auctionRe = new RegExp(`LEIL+AO\\s*0*${Number(auction)}\\s*[/-]\\s*${year}`);
  const lotRe = new RegExp(`LOTE\\s*0*${lot}(?!\\d)`);
  const wanted = client ? normalizeLabel(client) : null;
  return records.filter((r) => {
    if (r.year !== Number(year)) return false;
    const p = normalizeLabel(r.project ?? '');
    if (!auctionRe.test(p) || !lotRe.test(p)) return false;
    return !wanted || normalizeLabel(r.client ?? '').includes(wanted);
  });
}

/** Liga os registros às oportunidades e lotes; devolve as ligações, os lotes ambíguos e os lotes sem registro. */
export function matchRecords<R extends MatchableRecord>(records: R[], opportunities: MatchableOpportunity[]) {
  const matches = new Map<string, RecordMatch>();
  const ambiguous: AmbiguousLot[] = [];
  const lotsWithoutRecord: { opportunityId: string; scope: string }[] = [];
  // Propostas AAAA-NNN: ano e número base do código.
  const byCode = new Map(opportunities.filter((o) => o.category !== 'auction_study' && o.code).map((o) => [o.code!, o.id]));
  for (const r of records) {
    if (r.codeNumber == null) continue;
    const opp = byCode.get(`${r.year}-${String(r.codeNumber).padStart(3, '0')}`);
    if (opp) matches.set(r.id, { opportunityId: opp, scope: '' });
  }
  // Estudos de leilão NNN-AAAA: um código do controle por lote.
  for (const o of opportunities.filter((x) => x.category === 'auction_study')) {
    for (const scope of o.scopes) {
      if (parseLot(scope).lot == null) continue;
      const candidates = auctionLotCandidates(records, o.folder, scope);
      const codes = [...new Set(candidates.map((r) => `${r.year}-${String(r.codeNumber ?? '?').padStart(3, '0')}`))];
      if (!codes.length) { lotsWithoutRecord.push({ opportunityId: o.id, scope }); continue; }
      if (codes.length > 1) { ambiguous.push({ opportunityId: o.id, scope, codes }); continue; }
      for (const r of candidates) if (!matches.has(r.id)) matches.set(r.id, { opportunityId: o.id, scope });
    }
  }
  return { matches, ambiguous, lotsWithoutRecord };
}

/**
 * Revisão vigente: o registro com FILTRO = 1; com mais de um, o de data mais recente (e o último da planilha);
 * sem nenhum, o mais recente. Devolve também o aviso quando a marcação da planilha não basta.
 */
export function currentRevision<R extends MatchableRecord>(records: R[]): { current: R | null; warning: string | null } {
  if (!records.length) return { current: null, warning: null };
  const sorted = [...records].sort(chronological);
  const flagged = sorted.filter((r) => r.currentFlag === 1);
  if (flagged.length === 1) return { current: flagged[0], warning: null };
  if (flagged.length > 1) {
    return { current: flagged[flagged.length - 1], warning: `${flagged.length} revisões marcadas como vigentes (FILTRO = 1); vale a mais recente` };
  }
  return { current: sorted[sorted.length - 1], warning: 'Nenhuma revisão marcada como vigente (FILTRO = 1); vale a mais recente' };
}
