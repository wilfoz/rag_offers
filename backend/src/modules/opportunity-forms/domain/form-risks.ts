// Riscos propostos para a tabela de riscos contratuais da 06.06B e da 06.06C: o modelo agrupa os riscos da matriz do
// RFP e as linhas das abas Risk{n} pelas linhas da tabela e escreve um resumo em espanhol; cada risco guarda as fontes.
// O nível (Anexo 1 do formulário) é julgamento da equipe e não é proposto.
import type { FieldSource } from '../../../shared/domain/value-source.js';
import { RISK_TOPICS } from './form-map.js';

/** Risco de origem: da matriz do RFP (`R…`) ou de uma aba Risk{n} (`K…`). */
export interface RiskCandidate { id: string; origin: 'rfp' | 'workbook'; text: string; detail: string | null; source: FieldSource; ref: string }

export interface RawProposal { topic: string; ids: string[]; summary: string }
export interface ValidProposal { topic: string; summary: string; candidates: RiskCandidate[] }

/**
 * Descarta identificador inexistente e a proposta inteira quando a linha não é da tabela ou não sobra identificador
 * válido (`dropped` conta as propostas descartadas); junta propostas repetidas para a mesma linha.
 */
export function validateProposals(raw: RawProposal[], candidates: RiskCandidate[]): { valid: ValidProposal[]; dropped: number } {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const topics = new Map(RISK_TOPICS.map((t) => [t.label.toLowerCase(), t.label]));
  const out = new Map<string, ValidProposal>();
  let dropped = 0;
  for (const p of raw) {
    const topic = topics.get(p.topic.trim().toLowerCase());
    const found = [...new Set(p.ids.map((x) => x.trim()))].map((x) => byId.get(x)).filter((x): x is RiskCandidate => !!x);
    if (!topic || !found.length || !p.summary.trim()) { dropped++; continue; }
    const prev = out.get(topic);
    if (prev) { prev.candidates.push(...found.filter((f) => !prev.candidates.includes(f))); prev.summary = `${prev.summary} ${p.summary.trim()}`; }
    else out.set(topic, { topic, summary: p.summary.trim(), candidates: found });
  }
  return { valid: RISK_TOPICS.map((t) => out.get(t.label)).filter((x): x is ValidProposal => !!x), dropped };
}

/** Texto da coluna "Aspecto valorado": o resumo e as fontes. */
export function riskCellText(summary: string, refs: string[]): string {
  return `${summary}\nFuente: ${[...new Set(refs)].join('; ')}`;
}

export const RISK_SYSTEM = `Usted ayuda a un presupuestista de líneas de transmisión a completar la tabla de riesgos contractuales de la ficha FI.ELN.GEN-06.06 de Elecnor.
Recibe las filas de la tabla (riesgo y pregunta guía) y una lista de riesgos identificados: de la matriz de riesgos del RFP (identificador R…, en portugués, con documento y página) y de las pestañas Risk{n} de la planilla de costes (identificador K…, en español).
Para cada fila de la tabla a la que se apliquen riesgos de la lista, devuelva los identificadores que se aplican y un resumen. Reglas:
- Use sólo identificadores de la lista y filas de la tabla con su texto exacto en "topic".
- El resumen va en español, en una a tres frases, con los datos concretos (porcentajes, plazos, límites, responsable) tal como aparecen en los riesgos; no invente datos ni valore el nivel de riesgo.
- Un riesgo puede aplicarse a más de una fila sólo si trata claramente de ambas.
- Si ningún riesgo se aplica a una fila, no la incluya.`;

/** Prompt com as linhas da tabela e os riscos de origem. */
export function riskPrompt(candidates: RiskCandidate[]): string {
  const topics = RISK_TOPICS.map((t) => `- ${t.label}: ${t.guide}`).join('\n');
  const risks = candidates.map((c) => `${c.id} | ${c.text}${c.detail ? ` | ${c.detail}` : ''} | ${c.ref}`).join('\n');
  return `Filas de la tabla de riesgos:\n${topics}\n\nRiesgos identificados (identificador | texto | detalle | origen):\n${risks}`;
}
