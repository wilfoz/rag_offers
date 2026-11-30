/** Família de revisões de um documento e a escolha da revisão vigente. */
import { fold } from './text-normalization.js';

const REVISION_IN_NAME = /(?:^|[\s_\-(.])(?:r|rev\.?\s?|revisao\s?|revision\s?)(\d{1,2})(?=$|[\s_\-).])/i;

/** Revisão lida do nome ("PT-R2", "Rev.1", "rev 3"). */
export function revisionFromName(name: string): string | null {
  const base = name.replace(/\.[a-z0-9]{2,5}$/i, '');
  const m = REVISION_IN_NAME.exec(base);
  return m ? `R${+m[1]}` : null;
}

export const revisionRank = (revision: string | null): number => {
  const m = /^R(\d+)$/i.exec(revision ?? '');
  return m ? +m[1] : -1;
};

/**
 * Chave da família: tipo do documento e nome sem extensão, revisão, datas, versões e marcas de cópia.
 * "2026-050-LT-ENGIE-PT-R0.docx" e "2026-050-LT-ENGIE-PT-R2.pdf" caem na mesma família.
 */
export function familyKey(kind: string, lot: string | null, name: string): string {
  let s = name.replace(/\.[a-z0-9]{2,5}$/i, '');
  s = s.replace(/(?:^|[\s_\-(.])(?:r|rev\.?\s?|revisao\s?|revision\s?)\d{1,2}(?=$|[\s_\-).])/gi, ' ');
  s = s.replace(/\b\d{1,2}[.\-/_]\d{1,2}[.\-/_]\d{2,4}\b/g, ' ').replace(/\b\d{4}[.\-_]\d{2}[.\-_]\d{2}\b/g, ' ');
  s = s.replace(/\(\d+\)|\bc[oó]pia\b|\bcopy\b|\bfinal\b|\bv\d{1,2}\b/gi, ' ');
  const normalized = fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
  return `${kind}|${fold(lot ?? '')}|${normalized}`;
}

export interface FamilyMember { id: string; revision: string | null; deliveryDate: string | null; modifiedAt: Date }

/**
 * Vigentes de uma família: a revisão mais alta; sem revisão, a remessa mais recente; empate de remessa, a data
 * do arquivo. Formatos diferentes da mesma revisão (DOCX e PDF) ficam todos vigentes.
 */
export function currentMembers(members: FamilyMember[]): Set<string> {
  if (!members.length) return new Set();
  const maxRank = Math.max(...members.map((m) => revisionRank(m.revision)));
  let pool = members.filter((m) => revisionRank(m.revision) === maxRank);
  if (maxRank < 0) {
    const dates = pool.map((m) => m.deliveryDate).filter((d): d is string => !!d).sort();
    const lastDate = dates[dates.length - 1];
    if (lastDate) pool = pool.filter((m) => m.deliveryDate === lastDate);
    else {
      const last = Math.max(...pool.map((m) => m.modifiedAt.getTime()));
      pool = pool.filter((m) => m.modifiedAt.getTime() === last);
    }
  }
  return new Set(pool.map((m) => m.id));
}
