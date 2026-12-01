// Fichas FI.ELN.GEN-06.06 (add-opportunity-forms): onde está cada campo no formulário em espanhol e de onde vem o
// valor. O formulário é localizado pelo rótulo da célula, sem acento, caixa ou espaços; o valor vai na célula
// seguinte (ou noutra posição da mesma linha) ou no próprio parágrafo do rótulo. Campos de julgamento da equipe ficam
// com o texto-guia do formulário e são listados para preenchimento manual.
import { calculated, fmtNumber, workbookSource, type FieldSource, type WorkbookRef } from '../../../shared/domain/value-source.js';
import type { PageField, WorkbookData } from '../../project-page/domain/page-fields.js';

export type FormId = 'A' | 'B' | 'C';
export const FORM_IDS: FormId[] = ['A', 'B', 'C'];

export const FORM_TITLE: Record<FormId, string> = {
  A: '06.06A · Evaluación de oportunidad',
  B: '06.06B · Análisis de riesgos y presentación de la oferta',
  C: '06.06C · Análisis de riesgos y negociación de contrato',
};

/** Arquivo em branco de cada ficha em templates/fichas. */
export const FORM_TEMPLATES: Record<FormId, string> = {
  A: 'FI.ELN.GEN-06.06A Rev.01 (22_03_2021) EVALUACIÓN DE OPORTUNIDAD.docx',
  B: 'FI.ELN.GEN-06.06B Rev.03 (17_01_2025) ANÁLISIS DE RIESGOS Y PRESENTACIÓN DE LA OFERTA.docx',
  C: 'FI.ELN.GEN-06.06C Rev.03 (17_01_2025) ANÁLISIS DE RIESGOS Y NEGOCIACIÓN DE CONTRATO.docx',
};

/** Chaves dos valores que a base fornece. */
export type DataKey = 'project' | 'client' | 'code' | 'country' | 'entry_date' | 'delivery_date' | 'scope' | 'execution_term' | 'budget'
  | 'advance' | 'payment' | 'penalties' | 'guarantee' | 'sale_total' | 'gross_margin';

export interface FormField {
  key: DataKey | string;
  /** Rótulo da célula (ou do parágrafo, em `inline`), em espanhol, como no formulário. */
  label: string;
  /** Rótulo legível na tela. */
  title: string;
  kind: 'data' | 'manual';
  /** Célula do valor em relação à do rótulo, na mesma linha (padrão 1); 0 com `inline`. */
  offset?: number;
  /** Linha do valor em relação à do rótulo (padrão 0: a mesma linha). */
  rowOffset?: number;
  /** O valor vai no próprio parágrafo do rótulo ("Código: 2026-050"). */
  inline?: boolean;
}

const data = (key: DataKey, label: string, title: string, extra: Partial<FormField> = {}): FormField => ({ key, label, title, kind: 'data', ...extra });
const manual = (key: string, label: string, title: string, extra: Partial<FormField> = {}): FormField => ({ key, label, title, kind: 'manual', ...extra });

const IDENTIFICATION: FormField[] = [
  data('project', 'NOMBRE PROYECTO', 'Nombre proyecto'),
  data('client', 'CLIENTE', 'Cliente'),
  manual('public_private', 'CLIENTE', 'Público / Privado', { offset: 2 }),
  manual('process_type', 'TIPO DE PROCESO', 'Tipo de proceso / Formato adjudicación'),
  data('country', 'PAIS (ZONA)', 'País (Zona)'),
  manual('offer_type', 'TIPO DE OFERTA', 'Tipo de oferta'),
];

export const FORM_FIELDS: Record<FormId, FormField[]> = {
  A: [
    ...IDENTIFICATION,
    data('entry_date', 'Fecha de ENTRADA', 'Fecha de entrada'),
    data('delivery_date', 'Fecha PRESENTACION', 'Fecha de presentación'),
    data('scope', 'Alcance:', 'Alcance', { inline: true, offset: 0 }),
    manual('client_documents', 'Documentacion del cliente:', 'Documentación del cliente', { inline: true, offset: 0 }),
    data('execution_term', 'Plazo de Ejecucion', 'Plazo de ejecución'),
    data('budget', 'Presupuesto aprox', 'Presupuesto aprox.'),
    manual('validity', 'Validez oferta', 'Validez oferta / Aval'),
    manual('currency', 'Moneda de la oferta', 'Moneda de la oferta'),
    manual('evaluation', 'Criterio evaluacion', 'Criterio de evaluación'),
    manual('client_relation', 'Relacion con Cliente', 'Relación con el cliente'),
    manual('compliance', 'Riesgo de Compliance', 'Riesgo de compliance'),
    manual('security', 'Riesgo de Security', 'Riesgo de security'),
    manual('country_situation', 'Situacion del Pais', 'Situación del país'),
    manual('financing', 'Financiacion Proyecto', 'Financiación del proyecto'),
    manual('solvency', 'Solvencia cliente', 'Solvencia del cliente'),
    data('advance', '% Anticipo / Forma de pago', '% Anticipo / Forma de pago'),
    data('payment', 'Plazo de pago', 'Plazo de pago'),
    manual('investment', 'Inversion de Elecnor', 'Inversión de Elecnor'),
    manual('contract', 'Contrato', 'Contrato'),
    manual('suspension', 'Suspension /Terminacion', 'Suspensión / Terminación'),
    manual('equivalent_relief', 'Equivalent Project Relief', 'Equivalent project relief'),
    data('penalties', 'Penalizaciones y Limite de Responsabilidad', 'Penalizaciones y límite de responsabilidad'),
    manual('plant_rejection', 'Rechazo de Planta', 'Rechazo de planta'),
    manual('other_contract', 'Otros:', 'Otros (COD o CAP)'),
    manual('strategy', 'Estrategia/V. competitivas', 'Estrategia / ventajas competitivas'),
    manual('organizations', 'Organizaciones implicadas', 'Organizaciones implicadas'),
    manual('partner', 'Se requiere socio', 'Socio'),
    manual('partner_compliance', 'Compliance socio', 'Compliance del socio'),
    manual('prequalified', 'Precalificados', 'Precalificados'),
    manual('competition', 'Posible Competencia', 'Posible competencia'),
    manual('nominated_supplier', 'Suministrador nominado', 'Suministrador nominado'),
    manual('client_preferences', 'Preferencias del Cliente', 'Preferencias del cliente'),
    manual('decision', 'Decision de ofertar', 'Decisión de ofertar y responsables', { offset: 0 }),
  ],
  B: [
    ...IDENTIFICATION,
    data('code', 'Codigo:', 'Código', { inline: true, offset: 0 }),
    data('entry_date', 'Fecha de ENTRADA', 'Fecha de entrada'),
    data('delivery_date', 'Fecha PRESENTACION', 'Fecha de presentación'),
    data('scope', 'Alcance:', 'Alcance', { inline: true, offset: 0 }),
    data('execution_term', 'Plazo de Ejecucion', 'Plazo de ejecución'),
    data('budget', 'Presupuesto aprox', 'Presupuesto aprox.'),
    manual('validity', 'Validez oferta', 'Validez oferta / Aval'),
    manual('currency', 'Moneda de la oferta', 'Moneda de la oferta'),
    data('advance', 'Anticipo / Forma de pago', 'Anticipo / Forma de pago'),
    data('payment', 'Plazo de pago', 'Plazo de pago'),
    data('guarantee', 'Aval de Garantia', 'Aval de garantía'),
    data('penalties', 'Penalidad asociada', 'Penalidad asociada al plazo', { offset: 1 }),
    data('sale_total', 'Venta Total', 'Venta total', { offset: 4, rowOffset: 1 }),
    data('gross_margin', 'Margen Bruto', 'Margen bruto', { offset: 4 }),
    manual('fiscal', 'Definicion de estructura', 'Aspectos fiscales'),
    manual('strategy', 'Estrategia/ V. competitivas', 'Estrategia / ventajas competitivas'),
    manual('competition', 'Posible Competencia', 'Posible competencia'),
    manual('team', 'Contract Manager', 'Equipo de proyecto'),
    manual('approval', 'Resp. Oferta', 'Firma y aprobación', { offset: 0 }),
  ],
  C: [
    data('project', 'Nombre Proyecto', 'Nombre proyecto'),
    data('code', 'Codigo:', 'Código', { inline: true, offset: 0 }),
    data('scope', 'Alcance', 'Alcance'),
    data('client', 'Cliente', 'Cliente'),
    manual('public_private', 'Cliente', 'Público / Privado', { offset: 2 }),
    manual('parent_guarantee', 'Parent guarantee', 'Parent guarantee'),
    manual('process_type', 'Tipo de proceso', 'Tipo de proceso / Formato adjudicación'),
    data('country', 'Pais (Zona)', 'País (Zona)'),
    data('delivery_date', 'Fecha de presentacion', 'Fecha de presentación'),
    manual('offer_type', 'Tipo de Oferta', 'Tipo de oferta'),
    manual('signature_date', 'Fecha prevista de firma', 'Fecha prevista de firma'),
    manual('signing_organization', 'Organizacion firmante', 'Organización firmante'),
    manual('external_partner', 'Socio externo', 'Socio externo'),
    manual('internal_partner', 'Socio interno', 'Socio interno'),
    manual('consortium', 'UTE Consorcio', 'UTE / Consorcio'),
    data('sale_total', 'Importe del Contrato', 'Importe del contrato'),
    manual('euro_equivalent', '€ equivalentes', '€ equivalentes'),
    data('execution_term', 'Plazo de ejecucion', 'Plazo de ejecución'),
    manual('contract_language', 'Idioma del Contrato', 'Idioma del contrato'),
    manual('bid_bond', 'Aval de oferta', 'Aval de oferta'),
    manual('contract_type', 'Tipo de Contrato', 'Tipo de contrato'),
    manual('team', 'Contract Manager', 'Equipo de proyecto'),
    manual('approval', 'Resp. oferta', 'Firma y aprobación', { offset: 0 }),
  ],
};

/** Linhas da tabela de riscos contratuais da B e da C: rótulo e pergunta-guia do formulário. */
export const RISK_TOPICS: { label: string; guide: string }[] = [
  { label: 'Entrada en vigor de Contrato /Activación de Contrato', guide: '¿Hay límite de plazo para activación / entrada en vigor del contrato? Condiciones' },
  { label: 'Condiciones precedentes para inicio de trabajos y plazo', guide: 'Financiación, anticipo, entrada al sitio, permisos' },
  { label: 'Back-to-back', guide: 'Traspaso de condiciones del contrato del cliente final' },
  { label: 'Equivalent project relief', guide: '¿Los derechos de Elecnor quedan supeditados a un derecho equivalente del cliente?' },
  { label: 'Forma de pago', guide: 'Por avance / hitos, días desde certificación y factura, intereses por retraso' },
  { label: 'Permisos', guide: 'Responsabilidad de permisos y licencias; ¿lista cerrada?' },
  { label: 'Alcance', guide: 'Descripción e indefiniciones' },
  { label: 'Subcontratistas', guide: '¿Necesidad de aprobación por el cliente?' },
  { label: 'Riesgo geotécnico/subsuelo', guide: '¿Asumimos? (detallar)' },
  { label: 'Riesgos por terceros', guide: 'Interconexión, commissioning, otros contratistas' },
  { label: 'Requerimientos técnicos', guide: 'Condiciones PEM, garantías de disponibilidad, ingeniería' },
  { label: 'Penalizaciones', guide: 'Por retraso, por performance, otras; penalizaciones por hitos intermedios' },
  { label: 'Límite máximo penalizaciones', guide: '% del monto del contrato (único remedio / multa)' },
  { label: 'Límite de responsabilidad del contratista', guide: 'Monto y exclusiones; daños indirectos' },
  { label: 'Límite de responsabilidad del cliente', guide: 'Límite de responsabilidad del cliente' },
  { label: 'Recepción', guide: 'Condiciones para recepción provisional y definitiva' },
  { label: 'Rechazo de planta', guide: 'Fecha y condiciones' },
  { label: 'Garantía', guide: 'Periodo de garantía y condiciones' },
  { label: 'Avales', guide: 'Avales de buena ejecución, garantía o anticipo' },
  { label: 'Variaciones y ampliación de plazo/precio', guide: 'Condiciones para órdenes de cambio' },
  { label: 'Revisión de precios', guide: '¿Existen mecanismos de revisión de precios?' },
  { label: 'Suspensión', guide: 'Por impago o por voluntad del cliente: plazo y condiciones' },
  { label: 'Terminación', guide: 'Por impago u otros, por voluntad del cliente: plazo y condiciones' },
  { label: 'Cambio de Ley y Ley aplicable', guide: '¿Asumimos el riesgo? Ley aplicable' },
  { label: 'Fuerza mayor', guide: 'Definición, consecuencias y límite para terminar' },
  { label: 'Resolución de disputas', guide: 'DAB, peritaje, arbitraje, tribunal' },
  { label: 'Otros', guide: 'Otros riesgos contractuales' },
];

/** A tabela de riscos é a que contém esta coluna. */
export const RISK_TABLE_MARKER = 'Aspecto valorado';

/** Comparação de rótulos: sem acento, caixa, pontuação e espaços (o Word pode quebrar o rótulo em parágrafos). */
export const normalizeLabel = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9%€]+/g, ' ').trim();

export interface FormValue { key: string; title: string; value: string | null; reason: string | null; source: FieldSource | null }

export interface FormData {
  opportunity: { folder: string; code: string | null };
  page: PageField[];
  workbook: WorkbookData | null;
  /** Venda "TOTAL EPC" de RT e margem bruta da aba BDI, com as células. */
  economics: { saleTotal: { value: number; ref: string } | null; grossMarginPct: { value: number; ref: string } | null; workbook: WorkbookRef | null };
  /** Valor estimado do Controle de Ofertas, com a origem. */
  budget: { value: string; source: FieldSource } | null;
}

const money = (v: number) => `BRL ${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`;

/** Valor de cada chave de dado, com a fonte; sem fonte, o motivo. */
export function formValues(d: FormData): Map<string, FormValue> {
  const out = new Map<string, FormValue>();
  const set = (key: DataKey, title: string, value: string | null, source: FieldSource | null, reason: string | null) =>
    out.set(key, value ? { key, title, value, reason: null, source } : { key, title, value: null, reason: reason ?? 'sem fonte na base', source: null });
  const page = (k: string) => d.page.find((f) => f.key === k);
  const fromPage = (key: DataKey, pageKey: string, title: string, transform: (v: string) => string = (v) => v) => {
    const f = page(pageKey);
    if (f?.status === 'filled' && f.value) { const v = transform(f.value); set(key, title, v, f.source ? { ...f.source, title, value: v } : null, null); }
    else set(key, title, null, null, f?.reason ?? 'campo da página do projeto sem valor');
  };
  fromPage('project', 'project', 'Nombre proyecto');
  fromPage('client', 'client', 'Cliente');
  fromPage('country', 'states', 'País (Zona)', (v) => `Brasil (${v})`);
  fromPage('entry_date', 'rfp_received', 'Fecha de entrada');
  fromPage('delivery_date', 'proposal_delivery', 'Fecha de presentación');
  fromPage('execution_term', 'execution_term', 'Plazo de ejecución');
  fromPage('advance', 'advance', 'Anticipo / Forma de pago');
  fromPage('payment', 'payment', 'Plazo de pago');
  fromPage('penalties', 'penalties', 'Penalizaciones');
  fromPage('guarantee', 'guarantee', 'Aval de garantía');

  const code = d.opportunity.code ?? d.opportunity.folder.split(/\s+-\s+/)[0];
  set('code', 'Código', code, { kind: 'document', title: 'Código', value: code, file: { path: d.opportunity.folder }, location: 'nome da pasta da oportunidade', excerpt: d.opportunity.folder }, null);

  const wb = d.workbook;
  if (wb?.lines.length) {
    const lines = wb.lines.map((l) => `LT ${l.name}${l.lengthKm !== null ? ` (${fmtNumber(l.lengthKm, 1)} km)` : ''}`);
    const value = lines.join('; ');
    set('scope', 'Alcance', value, calculated('Alcance', value, 'linhas da planilha vigente (Datos) com a extensão',
      wb.lines.map((l) => ({ name: `L${l.number}`, value: l.name, source: workbookSource(wb.ref, `Linha ${l.number}`, l.name, l.source.name ?? 'Datos') }))), null);
  } else set('scope', 'Alcance', null, null, 'sem planilha vigente extraída');

  set('budget', 'Presupuesto aprox.', d.budget?.value ?? null, d.budget?.source ?? null, 'sem valor estimado no Controle de Ofertas');
  const e = d.economics;
  set('sale_total', 'Venta total', e.saleTotal ? money(e.saleTotal.value) : null,
    e.saleTotal && e.workbook ? workbookSource(e.workbook, 'Venta total (TOTAL EPC)', money(e.saleTotal.value), e.saleTotal.ref) : null, 'sem venda TOTAL EPC na aba RT');
  set('gross_margin', 'Margen bruto', e.grossMarginPct ? `${fmtNumber(e.grossMarginPct.value * 100, 2)} %` : null,
    e.grossMarginPct && e.workbook ? workbookSource(e.workbook, 'Margen bruto', `${fmtNumber(e.grossMarginPct.value * 100, 2)} %`, e.grossMarginPct.ref) : null, 'sem margem bruta na aba BDI');
  return out;
}

/** Disponibilidade da 06.06C: só depois que o Controle de Ofertas registra a oferta como ganha. */
export function contractFormAllowed(result: string | null): { allowed: boolean; reason: string | null } {
  return result === 'won'
    ? { allowed: true, reason: null }
    : { allowed: false, reason: 'A 06.06C é preenchida quando o Controle de Ofertas registra a oferta como ganha' };
}
