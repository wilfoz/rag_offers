// Unidades das cotações: forma canônica e conversão por tabela fixa. Unidade sem conversão conhecida não é convertida;
// a associação fica para confirmação do orçamentista.

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.\s]+/g, '').trim();

/** Forma canônica e grandeza de cada grafia. */
const UNITS: Record<string, { unit: string; dimension: string; factor: number }> = {
  t: { unit: 't', dimension: 'mass', factor: 1000 }, ton: { unit: 't', dimension: 'mass', factor: 1000 }, tonelada: { unit: 't', dimension: 'mass', factor: 1000 },
  toneladas: { unit: 't', dimension: 'mass', factor: 1000 },
  kg: { unit: 'kg', dimension: 'mass', factor: 1 }, quilo: { unit: 'kg', dimension: 'mass', factor: 1 }, quilograma: { unit: 'kg', dimension: 'mass', factor: 1 },
  km: { unit: 'km', dimension: 'length', factor: 1000 }, kml: { unit: 'km', dimension: 'length', factor: 1000 }, quilometro: { unit: 'km', dimension: 'length', factor: 1000 }, m: { unit: 'm', dimension: 'length', factor: 1 }, metro: { unit: 'm', dimension: 'length', factor: 1 },
  metros: { unit: 'm', dimension: 'length', factor: 1 }, ml: { unit: 'm', dimension: 'length', factor: 1 },
  m2: { unit: 'm²', dimension: 'area', factor: 1 }, 'm²': { unit: 'm²', dimension: 'area', factor: 1 }, ha: { unit: 'ha', dimension: 'area', factor: 10000 },
  m3: { unit: 'm³', dimension: 'volume', factor: 1 }, 'm³': { unit: 'm³', dimension: 'volume', factor: 1 },
  un: { unit: 'un', dimension: 'count', factor: 1 }, und: { unit: 'un', dimension: 'count', factor: 1 }, unid: { unit: 'un', dimension: 'count', factor: 1 },
  unidade: { unit: 'un', dimension: 'count', factor: 1 }, pc: { unit: 'un', dimension: 'count', factor: 1 }, pç: { unit: 'un', dimension: 'count', factor: 1 },
  peca: { unit: 'un', dimension: 'count', factor: 1 }, cj: { unit: 'cj', dimension: 'set', factor: 1 }, conjunto: { unit: 'cj', dimension: 'set', factor: 1 },
  furo: { unit: 'furo', dimension: 'hole', factor: 1 }, furos: { unit: 'furo', dimension: 'hole', factor: 1 },
  torre: { unit: 'torre', dimension: 'tower', factor: 1 }, torres: { unit: 'torre', dimension: 'tower', factor: 1 },
  mes: { unit: 'mês', dimension: 'month', factor: 1 }, mês: { unit: 'mês', dimension: 'month', factor: 1 }, meses: { unit: 'mês', dimension: 'month', factor: 1 },
  dia: { unit: 'dia', dimension: 'day', factor: 1 }, dias: { unit: 'dia', dimension: 'day', factor: 1 }, diaria: { unit: 'dia', dimension: 'day', factor: 1 },
  diarias: { unit: 'dia', dimension: 'day', factor: 1 },
  h: { unit: 'h', dimension: 'hour', factor: 1 }, hora: { unit: 'h', dimension: 'hour', factor: 1 }, horas: { unit: 'h', dimension: 'hour', factor: 1 },
  vb: { unit: 'vb', dimension: 'lump', factor: 1 }, verba: { unit: 'vb', dimension: 'lump', factor: 1 }, gl: { unit: 'vb', dimension: 'lump', factor: 1 },
  global: { unit: 'vb', dimension: 'lump', factor: 1 }, sv: { unit: 'vb', dimension: 'lump', factor: 1 }, servico: { unit: 'vb', dimension: 'lump', factor: 1 },
  lote: { unit: 'vb', dimension: 'lump', factor: 1 },
};

/** Unidade canônica; null quando a grafia não é conhecida. */
export function canonicalUnit(unit: string | null | undefined): { unit: string; dimension: string; factor: number } | null {
  if (!unit) return null;
  return UNITS[strip(unit)] ?? null;
}

/**
 * Fator para levar o preço unitário de `from` para `to` (preço por `to` = preço por `from` × fator).
 * Ex.: de t para kg, 1/1000. Null quando as unidades não se convertem.
 */
export function priceFactor(from: string | null | undefined, to: string | null | undefined): number | null {
  const a = canonicalUnit(from), b = canonicalUnit(to);
  if (!a || !b || a.dimension !== b.dimension) return null;
  return b.factor / a.factor;
}
