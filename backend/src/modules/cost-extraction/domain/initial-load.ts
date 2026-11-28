/** Regras da carga inicial, feita uma única vez, a partir de BASE/base.json. */

export interface BaseOffer { key: string; arq?: string; caminho?: string; mtime?: string | number; st?: string; ok?: boolean; [k: string]: unknown }
export interface BaseRecord { key: string; lt?: number; [k: string]: unknown }
/** Formato do base.json (nomes dos blocos e dos campos são os da fonte). */
export interface BaseFile {
  gerado_em?: string;
  ofertas: BaseOffer[];
  linhas?: BaseRecord[];
  histogramas?: BaseRecord[];
  producao?: BaseRecord[];
  solos?: BaseRecord[];
}

export const BASE_BLOCKS = ['linhas', 'histogramas', 'producao', 'solos'] as const;

export interface InitialLoadResult {
  offers: number; lines: number; histograms: number; production: number; soils: number;
  /** Ofertas ligadas a uma oportunidade já inventariada. */
  linked: number;
  /** Ofertas com planilha já extraída, marcadas de imediato como substituídas. */
  superseded: number;
  withCalcError: number;
  withoutOffer: string[];
}

/** Pasta e escopo a partir da chave "pasta[/escopo]|arquivo normalizado". */
export function folderAndScope(key: string): { folder: string; scope: string } {
  const [folderScope] = key.split('|');
  const [folder, ...rest] = folderScope.split('/');
  return { folder: folder.trim(), scope: rest.join('/').trim() };
}

/** Data de modificação informada pela base (ISO ou milissegundos). */
export function baseDate(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString();
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v;
  return null;
}

/** A base marca a oferta como planilha com erro de cálculo. */
export const hasCalcError = (o: BaseOffer): boolean => o.ok === false || (typeof o.st === 'string' && o.st !== 'OK');

/** Registro de produção sem o bloco fin (ignorado por decisão de 26/11/2026). */
export function withoutFin(r: BaseRecord): BaseRecord {
  const copy = { ...r };
  delete copy.fin;
  delete copy.d0;
  return copy;
}
