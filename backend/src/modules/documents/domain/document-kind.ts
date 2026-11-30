/** Classificação dos documentos por tipo, pela seção da pasta e pelo nome ou título. */
import { fold } from './text-normalization.js';

export type DocumentKind = 'client' | 'engineering' | 'supplier' | 'aneel' | 'proposal' | 'cost' | 'contract' | 'internal';
export const DOCUMENT_KINDS: DocumentKind[] = ['client', 'engineering', 'supplier', 'aneel', 'proposal', 'cost', 'contract', 'internal'];

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  client: 'Cliente', engineering: 'Engenharia', supplier: 'Fornecedor', aneel: 'ANEEL', proposal: 'Proposta',
  cost: 'Custo', contract: 'Contrato', internal: 'Gestão interna',
};

export type DocumentSubtype =
  | 'terms_of_reference' | 'technical_specification' | 'risk_matrix' | 'draft_contract' | 'technical_proposal'
  | 'commercial_proposal' | 'quotation' | 'schedule' | 'bill_of_materials' | 'tender_notice' | 'descriptive_memorial'
  | 'drawing' | 'route' | 'project_sheet' | 'meeting_minutes' | 'presentation' | 'environmental' | 'land' | 'survey';

export const DOCUMENT_SUBTYPES: DocumentSubtype[] = [
  'terms_of_reference', 'technical_specification', 'risk_matrix', 'draft_contract', 'technical_proposal', 'commercial_proposal',
  'quotation', 'schedule', 'bill_of_materials', 'tender_notice', 'descriptive_memorial', 'drawing', 'route', 'project_sheet',
  'meeting_minutes', 'presentation', 'environmental', 'land', 'survey',
];

/** Seções da pasta e o tipo correspondente; a ordem decide os casos ambíguos. */
const SECTION_RULES: [RegExp, DocumentKind][] = [
  [/proposta entregue|documentos? da proposta|^propostas?$/, 'proposal'],
  [/documentos? do cliente|documentos? cliente|edital|\brfp\b|\brfq\b/, 'client'],
  [/estudos? de custo|planilhas? (de )?custo/, 'cost'],
  [/cotac|cotiz|fornecedor/, 'supplier'],
  [/aneel/, 'aneel'],
  [/contrato|minuta/, 'contract'],
  [/engenharia|topografia|sondage|projetos? e croquis/, 'engineering'],
  [/ficha|reunio|reuniao|apresentac|fundiari|meio ambiente|referencias?$/, 'internal'],
];

/** Tipo pela seção ("5 - Proposta Entregue" já chega sem a numeração). */
export function kindFromSection(section: string | null): DocumentKind | null {
  if (!section) return null;
  const s = fold(section);
  return SECTION_RULES.find(([re]) => re.test(s))?.[1] ?? null;
}

const SUBTYPE_RULES: [RegExp, DocumentSubtype][] = [
  [/termo de referencia|terminos de referencia|(^|[^a-z])tdr([^a-z]|$)/, 'terms_of_reference'],
  [/matriz de riscos?|matriz de responsabilidade/, 'risk_matrix'],
  [/minuta( de)? contrato|minuta|draft contract/, 'draft_contract'],
  [/especificac(ao|oes) tecnicas?|especificacion(es)? tecnicas?|(^|[\s(])et[\s._]|^et$/, 'technical_specification'],
  [/proposta tecnica|propuesta tecnica|[-_ ]pt[-_ ]r?\d|[-_]pt[-_. ]/, 'technical_proposal'],
  [/proposta comercial|propuesta comercial|[-_ ]pc[-_ ]r?\d|[-_]pc[-_. ]/, 'commercial_proposal'],
  [/cotac|orcamento|cotizacion|quotation|presupuesto/, 'quotation'],
  [/cronograma|schedule|histograma/, 'schedule'],
  [/lista de materia|bill of materials|(^|[^a-z])lm[-_ ]/, 'bill_of_materials'],
  [/edital|aviso de licitac/, 'tender_notice'],
  [/memorial descritivo|memoria descriptiva/, 'descriptive_memorial'],
  [/kmz|kml|tracado|diretriz (da|do) (lt|linha|tracado)/, 'route'],
  [/planta|perfil|desenho|croqui|plano/, 'drawing'],
  [/ficha (de )?projeto|ficha projeto/, 'project_sheet'],
  [/(^|[^a-z])ata( de reuniao)?([^a-z]|$)|minuta de reuniao/, 'meeting_minutes'],
  [/apresentac|presentacion/, 'presentation'],
  [/ambiental|ibama|licenc|meio ambiente/, 'environmental'],
  [/fundiari|servidao|propriet/, 'land'],
  [/topograf|sondage|geotec/, 'survey'],
];

/** Subtipo pelo nome do arquivo e, na falta, pelo título (início do texto) e pelas pastas, da mais interna para a externa. */
export function subtypeOf(name: string, title = '', folders: string[] = []): DocumentSubtype | null {
  const stripped = [...folders].reverse().map((f) => fold(f).replace(/^\s*\d+(?:\.\d+)*\s*(?:-\s*)?/, '').trim());
  for (const text of [fold(name), fold(title).slice(0, 400), ...stripped]) {
    if (!text) continue;
    const hit = SUBTYPE_RULES.find(([re]) => re.test(text));
    if (hit) return hit[1];
  }
  return null;
}

export interface RuleClassification { kind: DocumentKind | null; subtype: DocumentSubtype | null }

/** Classificação pela regra: seção e nome. `kind` nulo quando a seção não decide (o modelo decide pelo conteúdo). */
export function classifyByRule(input: { section: string | null; name: string; title?: string; folders?: string[] }): RuleClassification {
  const subtype = subtypeOf(input.name, input.title, input.folders);
  let kind = kindFromSection(input.section);
  // Sem seção conhecida, alguns subtipos bastam para o tipo.
  if (!kind && subtype) {
    kind = ({ quotation: 'supplier', draft_contract: 'contract', technical_proposal: 'proposal', commercial_proposal: 'proposal', tender_notice: 'client', terms_of_reference: 'client' } as Partial<Record<DocumentSubtype, DocumentKind>>)[subtype] ?? null;
  }
  return { kind, subtype };
}
