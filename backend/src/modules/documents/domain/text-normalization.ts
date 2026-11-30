/** Texto sem acentos, em minúsculas e com espaços simples, para comparar rótulos e nomes. */
export const fold = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
