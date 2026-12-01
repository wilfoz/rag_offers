// Planilha de preços e cronograma no modelo do cliente (add-proposal-assembly, tarefa 3.5).
// O modelo de linguagem só sugere qual fato da planilha de custo vai em qual célula vazia do modelo; o valor gravado é
// sempre o do fato, com aba e célula de origem, e só depois da confirmação do orçamentista. Nenhum valor é calculado.

export type ClientModelKind = 'prices' | 'schedule';
export const CLIENT_MODEL_KINDS: ClientModelKind[] = ['prices', 'schedule'];
export const KIND_LABEL: Record<ClientModelKind, string> = { prices: 'Planilha de preços do cliente', schedule: 'Cronograma do cliente' };

const PRICES_RE = /pre[çc]os?|\bPPU\b|planilha\s+de\s+pre|quadro\s+de\s+quantidades|quantitativ|\bBOQ\b|or[çc]amento|abertura\s+do\s+pre/i;
const SCHEDULE_RE = /cronograma|marcos\s+contratuais|curva.*desembolso|desembolso/i;

/** Tipo de modelo que o caminho sugere (nome do arquivo ou pastas); null quando não parece modelo. */
export function candidateKind(path: string): ClientModelKind | null {
  if (!/\.(xlsx|xlsm)$/i.test(path)) return null;
  if (SCHEDULE_RE.test(path)) return 'schedule';
  if (PRICES_RE.test(path)) return 'prices';
  return null;
}

/** Fato da planilha de custo que pode ir para uma célula do modelo: sempre com aba e célula. */
export interface CostFact { id: string; label: string; value: number; sheet: string; cell: string; file: string; fileId: string | null; revision: string | null }

/** Conjunto de fatos de uma planilha de custo: com REIDI, sem REIDI ou a vigente. */
export interface FactSet {
  tag: 'C' | 'S' | 'V';
  label: string;
  file: string;
  fileId: string | null;
  revision: string | null;
  lines: { number: number; name: string }[];
  groups: { line: number | null; sheet: string; name: string; sale: number | null; source: string | null }[];
  activities: { line: number; sheet: string; group: string | null; name: string; unit: string | null; quantity: number | null; sale: number | null; source: Record<string, string> }[];
  schedule: { line: number; sheet: string; name: string; start: number | null; end: number | null; source: Record<string, string> }[];
}

const split = (ref: string | null | undefined) => {
  const m = ref ? /^(.+)!([A-Z]+\d+)$/.exec(ref) : null;
  return m ? { sheet: m[1], cell: m[2] } : null;
};

/**
 * Fatos para o modelo: venda por grupo de `RT` e `R{n}` e venda e quantidade das atividades de `S{n}` (planilha de
 * preços); meses de início e fim de `CR{n}` (cronograma). Zeros e valores sem célula de origem ficam de fora.
 */
export function buildFacts(sets: FactSet[], kind: ClientModelKind): CostFact[] {
  const out: CostFact[] = [];
  const add = (set: FactSet, label: string, value: number | null, ref: string | null | undefined) => {
    const at = split(ref);
    if (value === null || !Number.isFinite(value) || value === 0 || !at) return;
    out.push({ id: `${set.tag}:${at.sheet}!${at.cell}`, label: `[${set.label}] ${label}`, value, sheet: at.sheet, cell: at.cell, file: set.file, fileId: set.fileId, revision: set.revision });
  };
  for (const set of sets) {
    const line = (n: number | null) => (n === null ? 'Total do projeto' : `L${n} ${set.lines.find((l) => l.number === n)?.name ?? ''}`.trim());
    if (kind === 'prices') {
      for (const g of set.groups) add(set, `${line(g.line)} · ${g.sheet} · ${g.name} · venda (R$)`, g.sale, g.source);
      for (const a of set.activities) {
        const name = `${line(a.line)} · ${a.sheet} · ${a.group ? `${a.group} › ` : ''}${a.name}`;
        add(set, `${name} · venda (R$)`, a.sale, a.source.sale);
        add(set, `${name} · quantidade${a.unit ? ` (${a.unit})` : ''}`, a.quantity, a.source.quantity);
      }
    } else {
      for (const s of set.schedule) {
        add(set, `${line(s.line)} · ${s.sheet} · ${s.name} · mês de início`, s.start, s.source.startMonth);
        add(set, `${line(s.line)} · ${s.sheet} · ${s.name} · mês de fim`, s.end, s.source.endMonth);
      }
    }
  }
  // Mesmo fato em dois conjuntos (planilha vigente também indicada como com REIDI): fica o primeiro.
  const seen = new Set<string>();
  return out.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
}

/** Linha do modelo do cliente: textos (contexto) e células vazias que podem receber valor. */
export interface ModelRow { sheet: string; row: number; texts: { cell: string; text: string }[]; emptyCells: string[] }

export interface RawSuggestion { sheet: string; cell: string; fact: string; reason: string }
export interface ValidSuggestion { sheet: string; cell: string; rowText: string; fact: CostFact; reason: string }

/** Descarta fato inexistente, célula fora das células vazias do modelo e segunda sugestão para a mesma célula. */
export function validateSuggestions(raw: RawSuggestion[], facts: CostFact[], rows: ModelRow[]): { valid: ValidSuggestion[]; dropped: number } {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const cells = new Map<string, ModelRow>();
  for (const r of rows) for (const c of r.emptyCells) cells.set(`${r.sheet}!${c}`, r);
  const used = new Set<string>();
  const valid: ValidSuggestion[] = [];
  for (const s of raw) {
    const cell = s.cell.trim().toUpperCase().replace(/\$/g, '');
    const key = `${s.sheet.trim()}!${cell}`;
    const row = cells.get(key), fact = byId.get(s.fact.trim());
    if (!row || !fact || used.has(key)) continue;
    used.add(key);
    valid.push({ sheet: row.sheet, cell, rowText: row.texts.map((t) => t.text).join(' · '), fact, reason: s.reason.trim() });
  }
  return { valid, dropped: raw.length - valid.length };
}

/**
 * Linhas do modelo que ficaram sem valor: em cada aba, as linhas entre a primeira e a última célula confirmada que
 * têm célula vazia numa coluna que recebeu valor (as linhas irmãs das preenchidas). Cabeçalhos, títulos e linhas de
 * total com fórmula ficam de fora.
 */
export function unfilledRows(rows: ModelRow[], confirmed: { sheet: string; cell: string }[]): string[] {
  const at = (cell: string) => { const m = /^([A-Z]+)(\d+)$/.exec(cell)!; return { col: m[1], row: Number(m[2]) }; };
  const out: string[] = [];
  const done = new Set(confirmed.map((c) => `${c.sheet}!${c.cell}`));
  for (const sheet of [...new Set(confirmed.map((c) => c.sheet))]) {
    const cells = confirmed.filter((c) => c.sheet === sheet).map((c) => at(c.cell));
    const cols = new Set(cells.map((c) => c.col));
    const [first, last] = [Math.min(...cells.map((c) => c.row)), Math.max(...cells.map((c) => c.row))];
    for (const r of rows) {
      if (r.sheet !== sheet || r.row < first || r.row > last) continue;
      const missing = r.emptyCells.filter((c) => cols.has(at(c).col) && !done.has(`${sheet}!${c}`));
      if (missing.length) out.push(`${sheet}!${r.row} (${r.texts.map((t) => t.text).join(' · ').slice(0, 80)}): ${missing.join(', ')} sem valor`);
    }
  }
  return out;
}

export const MAPPING_SYSTEM =`Você ajuda um orçamentista de linhas de transmissão a preencher o modelo de planilha do cliente (planilha de preços ou cronograma) com valores da planilha de custo da empresa.
Você recebe as linhas do modelo, com os textos de cada linha e as células vazias que podem receber valor, e uma lista de fatos da planilha de custo, cada um com um identificador.
Para cada célula vazia que corresponde claramente a um único fato, sugira esse fato. Regras:
- Use só identificadores de fato da lista e só células vazias listadas.
- Nunca some, divida ou calcule valores: se a célula pede uma soma ou um rateio de fatos, não sugira nada para ela.
- Uma célula recebe no máximo um fato. Respeite a linha de transmissão (trecho) e a coluna: colunas "com REIDI" recebem fatos [com REIDI], colunas "sem REIDI" recebem fatos [sem REIDI].
- Células de fórmula, totais e percentuais não aparecem na lista; não invente células.
- Em "reason", diga em uma frase, em português, por que a célula e o fato correspondem (rótulo da linha e da coluna do modelo e rótulo do fato).
Na dúvida, não sugira: o orçamentista confere cada sugestão.`;

/** Prompt com as linhas do modelo e os fatos. */
export function mappingPrompt(kind: ClientModelKind, modelName: string, rows: ModelRow[], facts: CostFact[], truncated: string | null): string {
  const rowsText = rows.map((r) => `${r.sheet}!${r.row}: ${r.texts.map((t) => `${t.cell}="${t.text}"`).join(' | ')}${r.emptyCells.length ? ` || vazias: ${r.emptyCells.join(',')}` : ''}`).join('\n');
  const factsText = facts.map((f) => `${f.id} | ${f.label} | ${f.value}`).join('\n');
  return `Modelo do cliente (${KIND_LABEL[kind]}): ${modelName}${truncated ? `\nObservação: ${truncated}` : ''}\n\nLinhas do modelo (aba!linha: células com texto || células vazias):\n${rowsText}\n\nFatos da planilha de custo (identificador | rótulo | valor):\n${factsText}`;
}
