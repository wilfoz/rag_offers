/** Resposta com fontes: as citações apontam para trechos enviados e o texto citado está no trecho. */

/** Trecho enviado ao modelo, numerado a partir de 1. */
export interface Passage { number: number; text: string }

export interface ModelAnswer {
  found: boolean;
  answer: string;
  citations: { passage: number; quote: string }[];
}

export interface VerifiedAnswer {
  found: boolean;
  answer: string;
  citations: { passage: number; quote: string }[];
  /** Citações descartadas na conferência (número inexistente ou texto que não está no trecho). */
  rejected: { passage: number; quote: string; reason: string }[];
}

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[“”"'‘’«»]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** O texto citado está no trecho (sem diferença de acento, caixa, aspas e espaços), com pelo menos 3 caracteres. */
export function quoteMatches(passageText: string, quote: string): boolean {
  const q = normalize(quote ?? '');
  return q.length >= 3 && normalize(passageText).includes(q);
}

/**
 * Confere as citações do modelo contra os trechos. Resposta sem nenhuma citação válida é tratada como
 * informação não encontrada: o sistema nunca entrega resposta sem fonte.
 */
export function verifyAnswer(raw: ModelAnswer, passages: Passage[]): VerifiedAnswer {
  const byNumber = new Map(passages.map((p) => [p.number, normalize(p.text)]));
  const citations: VerifiedAnswer['citations'] = [];
  const rejected: VerifiedAnswer['rejected'] = [];
  for (const c of raw.citations ?? []) {
    const text = byNumber.get(c.passage);
    const quote = normalize(c.quote ?? '');
    if (text === undefined) rejected.push({ ...c, reason: 'trecho inexistente' });
    else if (quote.length < 3 || !text.includes(quote)) rejected.push({ ...c, reason: 'texto citado não está no trecho' });
    else if (!citations.some((x) => x.passage === c.passage && normalize(x.quote) === quote)) citations.push(c);
  }
  if (!raw.found || !citations.length) return { found: false, answer: '', citations: [], rejected };
  return { found: true, answer: raw.answer.trim(), citations, rejected };
}
