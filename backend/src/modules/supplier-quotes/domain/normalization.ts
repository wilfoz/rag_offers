// Normalização dos itens de uma categoria: o modelo agrupa os itens de fornecedores diferentes no mesmo item de
// comparação e diz a confiança; o fator de unidade sai da tabela fixa. Associação incerta vai para confirmação.
import { canonicalUnit, priceFactor } from './units.js';

export interface ItemForMatching { id: string; supplier: string; description: string; unit: string | null; quantity: number | null }

export interface RawGroup { name: string; unit: string | null; items: { id: string; confidence: 'high' | 'low' }[] }

export interface ProposedMatch { itemId: string; factor: number; confidence: 'high' | 'low'; reason: string | null }
export interface ProposedGroup { name: string; unit: string | null; matches: ProposedMatch[] }

/**
 * Valida os grupos: identificador inexistente ou repetido é descartado; o fator converte a unidade do item na do
 * grupo; unidade sem conversão (ou ausente quando o grupo tem unidade) deixa a associação incerta, com fator 1.
 */
export function validateGroups(raw: RawGroup[], items: ItemForMatching[]): { groups: ProposedGroup[]; dropped: number } {
  const byId = new Map(items.map((i) => [i.id, i]));
  const used = new Set<string>();
  let dropped = 0;
  const groups: ProposedGroup[] = [];
  for (const g of raw) {
    const unit = canonicalUnit(g.unit)?.unit ?? (g.unit?.trim() || null);
    const matches: ProposedMatch[] = [];
    for (const m of g.items) {
      const it = byId.get(m.id.trim());
      if (!it || used.has(it.id)) { dropped++; continue; }
      used.add(it.id);
      const same = (canonicalUnit(it.unit)?.unit ?? it.unit ?? null) === unit;
      const factor = same || !unit ? 1 : priceFactor(it.unit, unit);
      if (factor === null) { matches.push({ itemId: it.id, factor: 1, confidence: 'low', reason: `unidade "${it.unit ?? '—'}" sem conversão para "${unit}"` }); continue; }
      matches.push({ itemId: it.id, factor, confidence: m.confidence, reason: m.confidence === 'low' ? 'descrição não permite identificar o item com segurança' : null });
    }
    if (matches.length && g.name.trim()) groups.push({ name: g.name.trim(), unit, matches });
  }
  return { groups, dropped };
}

export const NORMALIZE_SYSTEM = `Você ajuda um orçamentista a comparar cotações de fornecedores de uma mesma categoria (material ou serviço de linha de transmissão).
Recebe os itens cotados, cada um com identificador, fornecedor, descrição, unidade e quantidade. Agrupe os itens equivalentes de fornecedores diferentes num mesmo item de comparação:
- Dê ao item de comparação um nome curto e a unidade de comparação (a mais comum entre os itens).
- Só agrupe itens que são o mesmo material ou o mesmo serviço (mesma bitola, classe, carga, tensão, tipo de ensaio…). Na dúvida, marque a confiança como "low".
- Um item cotado entra em um grupo só. Item sem equivalente forma um grupo sozinho.
- Use só identificadores da lista.`;

export function normalizePrompt(category: string, items: ItemForMatching[]): string {
  return `Categoria: ${category}\n\nItens cotados (identificador | fornecedor | descrição | unidade | quantidade):\n`
    + items.map((i) => `${i.id} | ${i.supplier} | ${i.description} | ${i.unit ?? '—'} | ${i.quantity ?? '—'}`).join('\n');
}
