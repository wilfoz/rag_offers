import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { QuoteRankRow, QuotesView, QuoteToConfirm } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import type { DocumentSource } from '../../core/source-panel/source';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { formatPlainDate } from '../../shared/formatting/formatting';
import { QUOTE_STATUS_LABEL, conditions, fmtMoney, headerCount, rowSource, sortedQuotes } from './quotes';

/**
 * Página Cotações (protótipo, seção 5): cotações recebidas por categoria, associações para confirmar, ranking por item
 * na base de comparação e total por fornecedor. É apoio: o sistema não escolhe fornecedor nem altera a planilha de custo.
 */
@Component({
  selector: 'app-quotes-page',
  imports: [RouterLink, SourceDirective],
  templateUrl: './quotes-page.html',
})
export class QuotesPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly scope = signal('');
  protected readonly view = signal<QuotesView | null>(null);
  protected readonly category = signal('');
  protected readonly item = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly f = { fmtMoney, headerCount, conditions, formatPlainDate };
  protected readonly statusLabel = QUOTE_STATUS_LABEL;
  protected readonly current = computed(() => this.view()?.categories.find((c) => c.category === this.category()) ?? this.view()?.categories[0] ?? null);
  protected readonly quotes = computed(() => sortedQuotes(this.current()?.quotes ?? []));
  protected readonly selectedItem = computed(() => {
    const c = this.current();
    return c?.items.find((i) => i.id === this.item()) ?? c?.items[0] ?? null;
  });
  protected readonly inProgress = computed(() => (this.view()?.categories ?? []).some((c) =>
    c.quotes.some((q) => q.status === 'queued' || q.status === 'extracting') || c.normalization?.status === 'queued' || c.normalization?.status === 'running'));

  ngOnInit(): void { void this.load(); }

  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  async load(scope = this.scope()): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    try {
      const v = await this.api.quotes(o.id, scope);
      this.view.set(v);
      this.scope.set(v.scope);
      if (!v.categories.some((c) => c.category === this.category())) this.category.set(v.categories[0]?.category ?? '');
      if (this.inProgress()) this.timer = setTimeout(() => void this.load(), 5000);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  selectScope(scope: string): void { this.item.set(null); void this.load(scope); }

  selectCategory(c: string): void { this.category.set(c); this.item.set(null); }

  async extract(onlyCategory: boolean): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    await this.run(async () => {
      const r = await this.api.extractQuotes(o.id, this.scope(), onlyCategory ? this.current()?.category : undefined);
      this.notice.set(`${r.extraction} cotação(ões) na fila de extração`
        + (r.waitingAnalysis ? `; ${r.waitingAnalysis} arquivo(s) ainda sem texto foram para a análise (peça a extração de novo depois)` : '') + '.');
      await this.load();
    });
  }

  async normalize(): Promise<void> {
    const o = this.opportunity(), c = this.current();
    if (!o || !c) return;
    await this.run(async () => {
      await this.api.normalizeQuotes(o.id, this.scope(), c.category);
      this.notice.set(`Normalização dos itens de ${c.category} na fila.`);
      await this.load();
    });
  }

  async decide(m: QuoteToConfirm, status: 'confirmed' | 'rejected'): Promise<void> {
    await this.run(async () => { await this.api.decideQuoteMatch(m.matchId, status); await this.load(); });
  }

  source(row: QuoteRankRow): DocumentSource | null {
    return rowSource(row, this.current()?.quotes.find((q) => q.id === row.quoteId));
  }

  confirmSource(m: QuoteToConfirm): DocumentSource | null {
    return m.fileId && m.path ? { kind: 'document', title: `Item cotado · ${m.supplier}`, value: m.description, file: { id: m.fileId, path: m.path }, location: m.page !== null ? `página ${m.page}` : 'página não identificada' } : null;
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try { await fn(); } catch (e) { this.error.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
}
