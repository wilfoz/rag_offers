// Extração de uma cotação pelo modelo de linguagem: o que é pedido, como o texto é apresentado (com a página) e a
// conferência dos números: cada preço tem de aparecer no texto da página citada, senão o item é descartado.
import type { Condition } from './ranking.js';

export interface ExtractedItem { description: string; unit: string | null; quantity: number | null; unitPrice: number | null; totalPrice: number | null; page: number | null }

export interface ExtractedQuote {
  hasPrices: boolean; supplier: string | null; number: string | null; date: string | null; validUntil: string | null; validityDays: number | null;
  currency: string | null; taxes: Condition; taxRatePct: number | null; taxText: string | null; freight: Condition; freightValue: number | null;
  freightText: string | null; paymentText: string | null; total: number | null; items: ExtractedItem[];
}

/** Página do documento, com o texto. */
export interface QuotePage { page: number; locator: string; text: string }

/** Números do texto em formato brasileiro ("1.234,56") ou americano ("1,234.56"), e inteiros. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\d[\d.,]*\d|\d/g)) {
    const t = m[0];
    const lastComma = t.lastIndexOf(','), lastDot = t.lastIndexOf('.');
    const candidates = new Set<number>();
    // Brasileiro: ponto de milhar, vírgula decimal.
    candidates.add(Number(t.replace(/\./g, '').replace(',', '.')));
    // Americano: vírgula de milhar, ponto decimal.
    candidates.add(Number(t.replace(/,/g, '')));
    if (lastComma < 0 && lastDot < 0) candidates.add(Number(t));
    for (const c of candidates) if (Number.isFinite(c)) out.push(c);
  }
  return out;
}

/** O valor aparece no texto (tolerância de meio centavo ou 0,01%). */
export function valueAppears(value: number, text: string): boolean {
  const tol = Math.max(0.005, Math.abs(value) * 0.0001);
  return numbersIn(text).some((n) => Math.abs(n - value) <= tol);
}

/**
 * Itens confirmados pelo texto: o preço unitário (ou, sem ele, o total) aparece na página citada (ou, sem página,
 * em alguma página). Devolve os itens aceitos e quantos foram descartados.
 */
export function verifyItems(items: ExtractedItem[], pages: QuotePage[]): { items: ExtractedItem[]; dropped: number } {
  const ok: ExtractedItem[] = [];
  for (const it of items) {
    const value = it.unitPrice ?? it.totalPrice;
    if (value === null) continue;
    const where = it.page !== null ? pages.filter((p) => p.page === it.page) : pages;
    if (where.some((p) => valueAppears(value, p.text))) ok.push(it);
  }
  return { items: ok, dropped: items.length - ok.length };
}

export const itemsSum = (items: ExtractedItem[]) => {
  const totals = items.map((i) => i.totalPrice ?? (i.unitPrice !== null && i.quantity !== null ? i.unitPrice * i.quantity : null));
  return totals.every((t) => t === null) ? null : totals.reduce<number>((s, t) => s + (t ?? 0), 0);
};

export const QUOTE_SYSTEM = `Você extrai os dados de uma cotação (proposta comercial) de fornecedor ou subcontratado para um orçamentista de linhas de transmissão.
Leia o texto, que vem com a marcação [página N], e devolva o cabeçalho e os itens com preço. Regras:
- Copie os números como estão no texto (sem calcular, somar ou converter); valores em reais como número (1.234,56 → 1234.56).
- Para cada item, informe a página em que o preço aparece.
- Se o documento não tem preços (proposta técnica, especificação, desenho, catálogo, condições gerais), responda hasPrices=false e itens vazios.
- Impostos: "included" se a cotação diz que os preços incluem impostos; "not_included" se diz que não incluem (informe a alíquota em taxRatePct só se estiver escrita); "not_informed" se não diz.
- Frete: "included" (CIF, frete incluso), "not_included" (FOB, frete à parte; freightValue só se o valor estiver escrito) ou "not_informed".
- Datas no formato AAAA-MM-DD; validade como data (validUntil) ou como prazo em dias (validityDays), o que estiver escrito.
- Não invente: campo que não está no texto fica null.`;

/** Texto das páginas para o prompt, até o limite de caracteres. */
export function quotePrompt(name: string, category: string, supplier: string | null, pages: QuotePage[], maxChars = 120_000): string {
  let body = '';
  for (const p of pages) {
    const chunk = `[página ${p.page}]\n${p.text}\n\n`;
    if (body.length + chunk.length > maxChars) { body += `[texto truncado a partir da página ${p.page}]`; break; }
    body += chunk;
  }
  return `Arquivo: ${name}\nCategoria: ${category}${supplier ? `\nFornecedor (pasta): ${supplier}` : ''}\n\n${body}`;
}
