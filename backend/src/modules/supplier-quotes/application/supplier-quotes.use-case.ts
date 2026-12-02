import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { ANALYZE_FILE_TASK, analysisTaskKey } from '../../documents/application/task-types.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { ProjectPageQueries } from '../../project-page/application/project-page.queries.js';
import { NORMALIZE_SYSTEM, normalizePrompt, validateGroups } from '../domain/normalization.js';
import { QUOTE_SYSTEM, itemsSum, quotePrompt, verifyItems } from '../domain/quote-extraction.js';
import { currentRevisions, inScope, quoteLocation } from '../domain/quote-files.js';
import { rankItem, supplierTotals, type MatchedItem, type QuoteHeader } from '../domain/ranking.js';
import {
  EXTRACT_QUOTE_TASK, NORMALIZATION_REPOSITORY, NORMALIZE_QUOTES_TASK, QUOTE_REPOSITORY,
  type NormalizationRepository, type QuoteRepository, type QuoteRow,
} from './ports.js';

const condition = z.enum(['included', 'not_included', 'not_informed']);
// A API de saída estruturada limita os campos anuláveis (16): textos ausentes vêm como "" e viram null aqui;
// só os números são anuláveis.
const EXTRACTION = z.object({
  hasPrices: z.boolean(), supplier: z.string(), number: z.string(), date: z.string(), validUntil: z.string(),
  validityDays: z.number().nullable(), currency: z.string(), taxes: condition, taxRatePct: z.number().nullable(), taxText: z.string(),
  freight: condition, freightValue: z.number().nullable(), freightText: z.string(), paymentText: z.string(), total: z.number().nullable(),
  items: z.array(z.object({ description: z.string(), unit: z.string(), quantity: z.number().nullable(), unitPrice: z.number().nullable(), totalPrice: z.number().nullable(), page: z.number().int().nullable() })),
});
const GROUPS = z.object({ groups: z.array(z.object({ name: z.string(), unit: z.string(), items: z.array(z.object({ id: z.string(), confidence: z.enum(['high', 'low']) })) })) });
const orNull = (s: string) => (s.trim() ? s.trim() : null);

/** Regra de comparação mostrada na tela. */
export const BASIS_TEXT = 'Preço unitário na unidade de comparação, mais os impostos quando a cotação os inclui ou informa a alíquota; frete informado somado no total do fornecedor. Imposto ou frete não informado não é estimado: aparece como observação.';

const isoDate = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const today = () => new Date().toISOString().slice(0, 10);
/** Nome do fornecedor: o extraído da cotação, a pasta ou o arquivo (o extraído vem vazio antes da extração). */
const label = (q: QuoteRow) => q.supplier || q.supplierFolder || q.fileName;

/**
 * Cotações de fornecedores: localização das cotações recebidas e da revisão vigente, extração, normalização e
 * ranking por item e por fornecedor. Apoio ao orçamentista: nada escolhe fornecedor nem altera a planilha de custo.
 */
@Injectable()
export class SupplierQuotes {
  constructor(
    private readonly page: ProjectPageQueries,
    @Inject(QUOTE_REPOSITORY) private readonly quotes: QuoteRepository,
    @Inject(NORMALIZATION_REPOSITORY) private readonly norms: NormalizationRepository,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  /** Atualiza a lista de cotações pelo inventário: categoria, fornecedor, lote, família e vigente. */
  private async sync(opportunityId: string) {
    const files = (await this.quotes.files(opportunityId)).filter((f) => quoteLocation(f.path));
    const seenHash = new Set<string>();
    // Cópia idêntica (mesmo conteúdo) de um arquivo já listado, no mesmo lote, não entra; em lotes diferentes, cada lote fica com a sua.
    const unique = files.filter((f) => { if (!f.hash) return true; const k = `${quoteLocation(f.path)!.lot ?? ""}|${f.hash}`; return seenHash.has(k) ? false : (seenHash.add(k), true); });
    const current = currentRevisions(unique);
    await this.quotes.sync(opportunityId, current.map(({ file, family, supersededBy }) => {
      const loc = quoteLocation(file.path)!;
      return { fileId: file.id, category: loc.category, supplierFolder: loc.supplier, lot: loc.lot, family, supersededBy, documentId: file.documentId };
    }));
    return files;
  }

  async view(opportunityId: string, requested: string) {
    const page = await this.page.get(opportunityId, requested);
    const scope = page.scope;
    const files = await this.sync(opportunityId);
    const all = (await this.quotes.list(opportunityId)).filter((q) => inScope(q.lot, scope));
    const current = all.filter((q) => !q.supersededBy && q.status === 'extracted');
    const items = await this.quotes.items(current.map((q) => q.id));
    const runs = await this.norms.latest(opportunityId, scope);
    const day = today();
    const categories = [...new Set(all.map((q) => q.category))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const out = [];
    for (const category of categories) {
      const quotes = all.filter((q) => q.category === category);
      const cur = current.filter((q) => q.category === category);
      const run = runs.find((r) => r.category === category) ?? null;
      const compare = run?.status === 'completed' ? await this.norms.compareItems(run.id) : [];
      const itemById = new Map(items.map((i) => [i.id, i]));
      const headers: QuoteHeader[] = cur.map((q) => ({ ...q, supplier: label(q) }));
      const matched: MatchedItem[] = [];
      const toConfirm = [];
      for (const c of compare) for (const m of c.matches) {
        const it = itemById.get(m.quoteItemId);
        if (!it || m.status === 'rejected') continue;
        if (m.confidence === 'low' && m.status !== 'confirmed') {
          const q = cur.find((x) => x.id === it.quoteId);
          toConfirm.push({ matchId: m.id, compareItem: c.name, unit: c.unit, supplier: q ? label(q) : '', description: it.description, itemUnit: it.unit, reason: m.reason, page: it.page, fileId: q?.fileId ?? null, path: q?.path ?? null });
          continue;
        }
        matched.push({ quoteId: it.quoteId, itemId: it.id, compareItemId: c.id, description: it.description, unit: it.unit, quantity: it.quantity, unitPrice: it.unitPrice, totalPrice: it.totalPrice, page: it.page, locator: it.locator, factor: m.factor });
      }
      const compareItems = compare.map((c) => ({ id: c.id, name: c.name, unit: c.unit }));
      out.push({
        category, quotes: quotes.map((q) => ({ ...q, supplier: label(q) })), normalization: run, toConfirm,
        items: compareItems.map((c) => ({ ...c, ranking: rankItem(c, headers, matched, day) })),
        totals: compareItems.length ? supplierTotals(compareItems, headers, matched, day) : [],
      });
    }
    const quoteFileIds = new Set(all.map((q) => q.fileId));
    return {
      scope, scopes: page.scopes, opportunity: page.opportunity, today: day, basis: BASIS_TEXT,
      counts: {
        files: all.length, current: all.filter((q) => !q.supersededBy).length, extracted: all.filter((q) => q.status === 'extracted').length,
        suppliers: new Set(all.filter((q) => !q.supersededBy).map((q) => `${q.category}|${q.supplierFolder ?? q.fileName}`)).size,
        unanalyzed: files.filter((f) => quoteFileIds.has(f.id) && !f.documentId).length,
      },
      categories: out,
    };
  }

  /** Enfileira a extração das cotações vigentes do escopo; arquivos ainda não analisados vão antes para a análise. */
  async requestExtraction(opportunityId: string, requested: string, category?: string) {
    const page = await this.page.get(opportunityId, requested);
    await this.sync(opportunityId);
    const files = new Map((await this.quotes.files(opportunityId)).map((f) => [f.id, f]));
    const todo = (await this.quotes.list(opportunityId))
      .filter((q) => inScope(q.lot, page.scope) && !q.supersededBy && (!category || q.category === category) && ['pending', 'failed', 'no_text'].includes(q.status));
    const toAnalyze = todo.filter((q) => !files.get(q.fileId)?.documentId);
    const toExtract = todo.filter((q) => files.get(q.fileId)?.documentId);
    const analysis = toAnalyze.length ? await this.queue.enqueueMany(ANALYZE_FILE_TASK, toAnalyze.map((q) => ({ payload: { fileId: q.fileId }, key: analysisTaskKey(q.fileId) }))) : 0;
    const extraction = toExtract.length ? await this.queue.enqueueMany(EXTRACT_QUOTE_TASK, toExtract.map((q) => ({ payload: { quoteId: q.id }, key: `${EXTRACT_QUOTE_TASK}:${q.id}` }))) : 0;
    for (const q of toExtract) await this.quotes.setStatus(q.id, 'queued', { error: null });
    return { extraction, analysis, waitingAnalysis: toAnalyze.length };
  }

  /** Execução no trabalhador: texto das páginas, extração pelo modelo e conferência dos preços no texto. */
  async executeExtraction(quoteId: string) {
    const q = await this.quotes.get(quoteId);
    if (!q) throw new NotFoundError(`Cotação ${quoteId} não encontrada`);
    if (!q.documentId) { await this.quotes.setStatus(quoteId, 'no_text', { error: 'arquivo ainda não analisado' }); return { status: 'no_text' }; }
    await this.quotes.setStatus(quoteId, 'extracting', { error: null });
    try {
      const pages = await this.quotes.pages(q.documentId);
      if (!pages.some((p) => p.text.trim())) { await this.quotes.setStatus(quoteId, 'no_text', { error: 'PDF sem texto extraído' }); return { status: 'no_text' }; }
      const out = await this.gateway.structured('extract_quote', { system: QUOTE_SYSTEM, prompt: quotePrompt(q.fileName, q.category, q.supplierFolder, pages) }, EXTRACTION,
        { opportunityId: q.opportunityId, quoteId });
      const fixed = {
        ...out, supplier: orNull(out.supplier), number: orNull(out.number), date: isoDate(out.date), validUntil: isoDate(out.validUntil), currency: orNull(out.currency),
        taxText: orNull(out.taxText), freightText: orNull(out.freightText), paymentText: orNull(out.paymentText),
        items: out.items.map((i) => ({ ...i, unit: orNull(i.unit) })),
      };
      if (!out.hasPrices || !out.items.length) {
        await this.quotes.saveExtraction(quoteId, { ...fixed, hasPrices: false }, [], 0, null, pages);
        await this.quotes.setStatus(quoteId, 'no_prices');
        return { status: 'no_prices' };
      }
      const { items, dropped } = verifyItems(fixed.items, pages);
      await this.quotes.saveExtraction(quoteId, fixed, items, dropped, itemsSum(items), pages);
      await this.quotes.setStatus(quoteId, items.length ? 'extracted' : 'no_prices', { error: dropped ? `${dropped} item(ns) descartado(s): preço não encontrado no texto da página` : null });
      return { status: 'extracted', items: items.length, dropped };
    } catch (e) {
      await this.quotes.setStatus(quoteId, 'failed', { error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }

  async requestNormalization(opportunityId: string, requested: string, category: string) {
    if (!category?.trim()) throw new InvalidInputError('Informe a categoria');
    const { scope } = await this.page.get(opportunityId, requested);
    const key = `${NORMALIZE_QUOTES_TASK}:${opportunityId}:${scope}:${category}`;
    const active = await this.queue.lastByKey(key);
    if (active && (active.status === 'pending' || active.status === 'running')) return { taskId: active.id, created: false };
    const id = await this.norms.create(opportunityId, scope, category);
    const { task } = await this.queue.enqueue(NORMALIZE_QUOTES_TASK, { normalizationId: id }, { key, maxAttempts: 1 });
    await this.norms.setTask(id, task.id);
    return { normalizationId: id, taskId: task.id, created: true };
  }

  /** Execução no trabalhador: agrupa os itens das cotações vigentes extraídas da categoria. */
  async executeNormalization(normalizationId: string) {
    const run = await this.norms.run(normalizationId);
    if (!run) throw new NotFoundError(`Normalização ${normalizationId} não encontrada`);
    await this.norms.start(normalizationId);
    try {
      const quotes = (await this.quotes.list(run.opportunityId))
        .filter((q) => q.category === run.category && !q.supersededBy && q.status === 'extracted' && inScope(q.lot, run.scope));
      const items = await this.quotes.items(quotes.map((q) => q.id));
      if (!items.length) throw new InvalidInputError('Nenhum item extraído nesta categoria: extraia as cotações antes');
      const forMatching = items.map((i) => ({ id: `I${i.id}`, supplier: label(quotes.find((q) => q.id === i.quoteId)!), description: i.description, unit: i.unit, quantity: i.quantity }));
      const out = await this.gateway.structured('normalize_quote_items', { system: NORMALIZE_SYSTEM, prompt: normalizePrompt(run.category, forMatching) }, GROUPS,
        { opportunityId: run.opportunityId, quoteNormalizationId: normalizationId });
      const { groups, dropped } = validateGroups(out.groups.map((g) => ({ ...g, unit: orNull(g.unit) })), forMatching);
      await this.norms.finish(normalizationId, groups.map((g) => ({ ...g, matches: g.matches.map((m) => ({ ...m, itemId: m.itemId.slice(1) })) })), dropped);
      return { groups: groups.length, dropped };
    } catch (e) {
      await this.norms.fail(normalizationId, e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  async decide(matchId: string, status: string) {
    if (!['confirmed', 'rejected', 'proposed'].includes(status)) throw new InvalidInputError('Situação inválida: use confirmed, rejected ou proposed');
    const r = await this.norms.decide(matchId, status as 'confirmed' | 'rejected' | 'proposed');
    if (!r) throw new NotFoundError(`Associação ${matchId} não encontrada`);
    return r;
  }
}
