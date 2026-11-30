/**
 * Seleção padrão dos documentos do cliente para a análise (decisão de 30/11/2026: principais tipos, e o
 * orçamentista acrescenta ou retira). A regra olha o nome e as pastas abaixo da seção, não o subtipo gravado.
 */
import { fold } from '../../documents/domain/text-normalization.js';

const INCLUDE: RegExp[] = [
  /(^|[^a-z])(rfp|rfq)([^a-z]|$)/,
  /termo de referencia|terminos de referencia|(^|[^a-z])tdr([^a-z]|$)/,
  /especificac(ao|oes) tecnicas?|especificacion(es)? tecnicas?|(^|[\s(])et[\s._]|^et$/,
  /edital|aviso de licitac/,
  /minuta|anexos? (do |ao )?contrat|contrato/,
  /matriz de (riscos?|responsabilidades?)/,
  /multas?|penalidades/,
  /seguros?/,
  /marcos contratuais|cronograma contratual/,
  /garantias?/,
  /diretrizes e requisitos|requisitos da contratante|diretrizes de (saude|seguranca|planejamento|gestao|documentacao)/,
  /saude e seguranca|seguranca do trabalho|(^|[^a-z])sms([^a-z]|$)/,
];

const EXCLUDE: RegExp[] = [
  /planta|perfil|desenho|croqui|silhueta|matriz de embalagem|plotac/,
  // Traçados saem pela extensão (KMZ, KML); "traçado" no nome de uma especificação não exclui.
  /(^|[^a-z])(kmz|kml|dwg)([^a-z]|$)/,
  /planilha de precos|modelos? de (fianca|termo)|codigo de conduta|politica/,
];

export interface SelectableDocument { name: string; folders: string[]; subtype: string | null; extension: string }

/** Verdadeiro quando o documento entra na seleção padrão. */
export function isDefaultSelection(d: SelectableDocument): boolean {
  // O subtipo gravado pode vir do título ou de regras antigas da ingestão: a seleção decide só pelo nome e pelas pastas.
  if (['kmz', 'kml', 'dwg'].includes(d.extension)) return false;
  const strip = (s: string) => fold(s).replace(/^\s*\d+(?:\.\d+)*\s*(?:-\s*)?/, '').trim();
  const texts = [fold(d.name), ...d.folders.map(strip)];
  if (texts.some((t) => EXCLUDE.some((re) => re.test(t)))) return false;
  return texts.some((t) => INCLUDE.some((re) => re.test(t)));
}
