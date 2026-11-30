/** Fatos da planilha de custo mais próximos de uma exigência, por palavras em comum. */
import { fold } from '../../documents/domain/text-normalization.js';
import type { WorkbookFact } from './requirement.js';

const STOPWORDS = new Set(['para', 'pela', 'pelo', 'pelos', 'pelas', 'com', 'sem', 'que', 'dos', 'das', 'nos', 'nas', 'uma', 'uns', 'umas', 'por', 'sobre',
  'entre', 'deve', 'devera', 'deverao', 'sera', 'serao', 'todos', 'todas', 'cada', 'conforme', 'contratada', 'contratante', 'quando', 'onde', 'como',
  'mais', 'menos', 'este', 'esta', 'esse', 'essa', 'item', 'itens', 'servicos', 'servico', 'obra', 'obras', 'acordo', 'caso', 'apos', 'ser', 'ter']);

export const words = (text: string): Set<string> =>
  new Set((fold(text).match(/[a-z0-9]+/g) ?? []).filter((w) => (w.length >= 4 || /^\d+$/.test(w)) && !STOPWORDS.has(w)).map((w) => w.replace(/(oes|aes|s)$/, '')));

/** Até `limit` fatos com mais palavras em comum com o texto; os fatos gerais vêm sempre. */
export function selectFacts(text: string, facts: WorkbookFact[], limit = 25): WorkbookFact[] {
  const target = words(text);
  const scored = facts.filter((f) => !f.general).map((f) => {
    let score = 0;
    for (const w of words(f.label)) if (target.has(w)) score++;
    return { f, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.f);
  return [...facts.filter((f) => f.general), ...scored];
}

/** Texto de um fato para o pedido ao modelo. */
export const factLine = (f: WorkbookFact) => `${f.id}: ${f.label} = ${f.value} (aba ${f.sheet}${f.cell ? `, célula ${f.cell}` : ''})`;
