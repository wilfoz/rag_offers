/** Exigências e riscos do RFP: categorias, atendimento (sugerido ou confirmado), responsável e limite. */
import { fold } from '../../documents/domain/text-normalization.js';

export type RequirementCategory = 'technical' | 'commercial' | 'contractual' | 'hse';
export const REQUIREMENT_CATEGORIES: RequirementCategory[] = ['technical', 'commercial', 'contractual', 'hse'];
export const CATEGORY_LABEL: Record<RequirementCategory, string> = {
  technical: 'Técnica', commercial: 'Comercial', contractual: 'Contratual', hse: 'SMS e meio ambiente',
};

export type Compliance = 'complies' | 'deviation' | 'to_clarify';
export const COMPLIANCE_VALUES: Compliance[] = ['complies', 'deviation', 'to_clarify'];
export const COMPLIANCE_LABEL: Record<Compliance, string> = { complies: 'Atende', deviation: 'Desvio', to_clarify: 'A esclarecer' };

/** A sugestão do modelo nunca vale como decisão: só o orçamentista confirma. */
export type ComplianceOrigin = 'suggested' | 'confirmed';

export type RiskResponsible = 'contractor' | 'client' | 'shared' | 'not_defined';
export const RISK_RESPONSIBLES: RiskResponsible[] = ['contractor', 'client', 'shared', 'not_defined'];
export const RESPONSIBLE_LABEL: Record<RiskResponsible, string> = {
  contractor: 'Contratada', client: 'Cliente', shared: 'Compartilhado', not_defined: 'Não definido',
};

/** Fato da planilha de custo vigente que pode sustentar uma sugestão de atendimento. */
export interface WorkbookFact { id: string; label: string; value: string; sheet: string; cell: string | null; general?: boolean }

export const NO_COST_WORKBOOK = 'sem planilha de custo vigente extraída';

/** Chave para juntar exigências repetidas e herdar confirmações entre gerações: texto normalizado e documento. */
export const requirementKey = (documentId: string, text: string) => `${documentId}|${fold(text).replace(/[^a-z0-9]+/g, ' ').trim()}`;

/**
 * Risco da contratada que o documento declara sem limite. Limite não informado não é "sem limite": o documento
 * só não fala nisso, e o item fica para o orçamentista verificar.
 */
export function isUnboundedContractorRisk(r: { responsible: RiskResponsible; limit: string | null }): boolean {
  return r.responsible === 'contractor' && !!r.limit && /sem limite|ilimitad|nao (ha|existe) limite|integralmente|sem teto/.test(fold(r.limit));
}
