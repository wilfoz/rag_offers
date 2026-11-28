/** Leitura do nome da pasta de primeiro nível de uma oportunidade. */

export type OpportunityCategory = 'proposal' | 'auction_study' | 'non_standard';

export interface ParsedOpportunityFolder {
  category: OpportunityCategory;
  code: string | null;
  projectType: string | null;
  client: string | null;
  project: string | null;
}

/** Tipos de projeto que aparecem nos nomes de pasta. Mais de um tipo é unido por " + " (por exemplo "BESS + HV"). */
export const PROJECT_TYPES = new Set(['LT', 'HV', 'BESS', 'UTE']);

const PROPOSAL_RE = /^(\d{4})-(\d{3})\s*-\s*(.*)$/;
const AUCTION_RE = /^(\d{3})-(\d{4})$/;
/** Separador entre partes: hífen ou travessão com espaço em pelo menos um dos lados ("HV- AXIA", "2026-026- LT"). */
const SEPARATOR_RE = /\s+[-–]\s*|\s*[-–]\s+/;

/**
 * Padrão `AAAA-NNN - TIPO - CLIENTE - EMPREENDIMENTO`. O empreendimento pode ter hífens
 * ("Ribeirão Preto - Santa Bárbara D´Oeste"), por isso é o restante do nome.
 * Estudos de leilão: `NNN-AAAA` ("004-2026"), com cliente e empreendimento pendentes.
 */
export function parseOpportunityFolder(name: string): ParsedOpportunityFolder {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (AUCTION_RE.test(clean)) return { category: 'auction_study', code: clean, projectType: null, client: null, project: null };
  const m = PROPOSAL_RE.exec(clean);
  if (!m) return { category: 'non_standard', code: null, projectType: null, client: null, project: null };
  const code = `${m[1]}-${m[2]}`;
  // Consome as partes do início (tipos e cliente) e mantém o restante como está escrito.
  let rest = m[3].trim();
  const next = (): string | null => {
    if (!rest) return null;
    const sep = new RegExp(SEPARATOR_RE.source).exec(rest);
    const part = (sep ? rest.slice(0, sep.index) : rest).trim();
    rest = sep ? rest.slice(sep.index + sep[0].length).trim() : '';
    return part;
  };
  const types: string[] = [];
  let part = next();
  while (part !== null && PROJECT_TYPES.has(part.toUpperCase())) { types.push(part.toUpperCase()); part = next(); }
  if (!types.length || !part) return { category: 'non_standard', code, projectType: types.join(' + ') || null, client: null, project: null };
  return { category: 'proposal', code, projectType: types.join(' + '), client: part, project: rest || null };
}

/** Pastas de primeiro nível que não são oportunidades. */
export const isSystemFolder = (name: string): boolean => /^(\$recycle\.bin|system volume information|\..*)$/i.test(name);
