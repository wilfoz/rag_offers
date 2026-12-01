// Sugestão dos traçados usados no clima: KMZ da oportunidade com eixo de LT, fora acessos, canteiros e áreas.

export interface RouteCandidate {
  documentId: string;
  name: string;
  path: string;
  axisName: string | null;
  axisRule: 'name' | 'longest' | null;
  axisLengthKm: number | null;
}

const EXCLUDED = /acesso|canteiro|area|vegeta|supress|apoio|bota.?fora|jazida|interfer|travessia|propriet|fundiari|prospec|licenc|ibama|\bapp\b|reserva/;

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Nome de arquivo de linha de transmissão: "LT 500 kV …", "LT-REGIAC-00-230…". */
const LINE_FILE = /(^|[^a-z])lt([^a-z].*\d{2,3}\s*kv|-[a-z]+-\d{2}-\d{2,3}\b)/;

/**
 * Sugerido: eixo escolhido pelo nome (centerline, LT…) ou arquivo com nome de LT e tensão; e nem o caminho nem o
 * eixo indicam acessos, canteiros, áreas ou licenciamento.
 */
export function isSuggestedRoute(c: RouteCandidate): boolean {
  if (!c.axisName || !c.axisLengthKm || c.axisLengthKm < 1) return false;
  if (c.axisRule !== 'name' && !LINE_FILE.test(fold(c.name))) return false;
  return !EXCLUDED.test(fold(`${c.path} ${c.axisName}`));
}
