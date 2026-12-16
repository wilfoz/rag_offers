/** Vetor no formato de texto do pgvector ("[0.1,0.2,...]"); valores não finitos viram 0. */
export const toVectorLiteral = (v: number[]) => `[${v.map((x) => (Number.isFinite(x) ? x : 0)).join(',')}]`;
