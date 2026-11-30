/** Idioma do texto (português ou espanhol), pela frequência de palavras e terminações características. */

export type Language = 'pt' | 'es';

const PT_WORDS = new Set(['do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'os', 'as', 'ao', 'aos', 'à', 'é', 'não', 'são', 'com', 'uma', 'um',
  'pelo', 'pela', 'seu', 'sua', 'também', 'será', 'serão', 'deverá', 'após', 'então', 'até', 'mês', 'meses', 'prazo', 'obras', 'contratada']);
const ES_WORDS = new Set(['el', 'los', 'las', 'del', 'en', 'y', 'es', 'con', 'una', 'un', 'al', 'su', 'sus', 'también', 'será', 'serán', 'deberá',
  'después', 'entonces', 'hasta', 'mes', 'meses', 'plazo', 'obras', 'contratista', 'según', 'suministro']);

export function detectLanguage(text: string): Language | null {
  const words = text.slice(0, 20000).toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  let pt = 0, es = 0;
  for (const w of words) {
    // Palavras comuns às duas línguas ("meses", "será") contam para as duas e não decidem.
    if (PT_WORDS.has(w)) pt++;
    if (ES_WORDS.has(w)) es++;
    if (/(ção|ções|ão|ões|lh|nh)/.test(w)) pt++;
    if (/(ción|ciones|ñ|ll)/.test(w) && !/lh|nh/.test(w)) es++;
  }
  if (pt + es < 3 || pt === es) return null;
  return pt > es ? 'pt' : 'es';
}
