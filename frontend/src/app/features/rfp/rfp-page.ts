import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { Compliance, DeliveryComparisonView, RfpAnalysisView, RfpCandidate, RfpRequirement } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { formatDateTime } from '../../shared/formatting/formatting';
import {
  CATEGORY_LABEL, COMPLIANCE_LABEL, COMPLIANCE_TAG, RESPONSIBLE_LABEL, factSource, filterRequirements, itemSource, selectionSummary, sourceShort, unbounded, wordDiff,
  type Filter,
} from './rfp';

type Tab = 'requirements' | 'risks' | 'deliveries';

/**
 * Análise do RFP (tela complementar do protótipo): matriz de exigências com o atendimento sugerido pelo modelo e
 * confirmado pelo orçamentista, riscos e comparação entre remessas. Cada item abre a origem no painel lateral.
 */
@Component({
  selector: 'app-rfp-page',
  imports: [FormsModule, RouterLink, SourceDirective],
  templateUrl: './rfp-page.html',
  styleUrl: './rfp-page.css',
})
export class RfpPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly scopes = signal<{ scope: string; documents: number }[]>([]);
  protected readonly scope = signal('');
  protected readonly view = signal<RfpAnalysisView | null>(null);
  protected readonly candidates = signal<RfpCandidate[]>([]);
  protected readonly selected = signal<Set<string>>(new Set());
  protected readonly choosing = signal(false);
  protected readonly tab = signal<Tab>('requirements');
  protected readonly filter = signal<Filter>({ category: '', compliance: '' });
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly deliveryDates = signal<{ date: string; documents: number }[]>([]);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly comparison = signal<DeliveryComparisonView | null>(null);
  protected readonly f = { sourceShort, itemSource, factSource, wordDiff, formatDateTime, unbounded };
  protected readonly labels = { category: CATEGORY_LABEL, compliance: COMPLIANCE_LABEL, tag: COMPLIANCE_TAG, responsible: RESPONSIBLE_LABEL };
  protected readonly categories = Object.entries(CATEGORY_LABEL);
  protected readonly complianceOptions = Object.entries(COMPLIANCE_LABEL) as [Compliance, string][];
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly analysis = computed(() => this.view()?.analysis ?? null);
  protected readonly running = computed(() => ['pending', 'running'].includes(this.analysis()?.status ?? ''));
  protected readonly requirements = computed(() => filterRequirements(this.view()?.requirements ?? [], this.filter()));
  protected readonly selection = computed(() => selectionSummary(this.candidates(), this.selected()));
  protected readonly br = (iso: string) => iso.split('-').reverse().join('/');

  ngOnInit(): void {
    void this.init();
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  private async init() {
    const o = this.opportunity();
    if (!o) return;
    try {
      const scopes = await this.api.rfpScopes(o.id);
      this.scopes.set(scopes);
      await this.selectScope(scopes[0]?.scope ?? '');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  async selectScope(scope: string): Promise<void> {
    this.scope.set(scope);
    this.comparison.set(null);
    await Promise.all([this.load(), this.loadCandidates(), this.loadDeliveries()]);
    if (!this.analysis()) this.choosing.set(true);
  }

  private async load() {
    const o = this.opportunity()!;
    try {
      this.view.set(await this.api.rfpAnalysis(o.id, this.scope()));
      if (this.running()) this.poll();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private async loadCandidates() {
    const docs = await this.api.rfpDocuments(this.opportunity()!.id, this.scope());
    this.candidates.set(docs);
    const last = this.analysis()?.documentIds;
    this.selected.set(new Set(last?.length ? docs.filter((d) => last.includes(d.id)).map((d) => d.id) : docs.filter((d) => d.defaultSelected).map((d) => d.id)));
  }

  private async loadDeliveries() {
    const dates = await this.api.deliveries(this.opportunity()!.id, this.scope());
    this.deliveryDates.set(dates);
    this.from.set(dates.length > 1 ? dates[dates.length - 2].date : '');
    this.to.set(dates.length ? dates[dates.length - 1].date : '');
  }

  private poll() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(), 4000);
  }

  toggle(id: string, on: boolean): void {
    const s = new Set(this.selected());
    if (on) s.add(id); else s.delete(id);
    this.selected.set(s);
  }

  async generate(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.api.requestRfpAnalysis(this.opportunity()!.id, this.scope(), [...this.selected()]);
      this.notice.set(r.created ? 'Geração na fila. A matriz aparece aqui quando terminar.' : 'Já havia uma geração em andamento para este escopo.');
      this.choosing.set(false);
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async confirm(r: RfpRequirement, compliance: Compliance): Promise<void> {
    try {
      const updated = await this.api.confirmCompliance(r.id, compliance, r.note);
      this.view.update((v) => v && { ...v, requirements: v.requirements.map((x) => (x.id === r.id ? { ...x, ...updated } : x)) });
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  async export(): Promise<void> {
    const a = this.analysis();
    if (!a) return;
    try {
      const r = await this.api.exportRfpAnalysis(a.id);
      this.notice.set(`Matriz exportada: ${r.path} (${r.requirements} exigências, ${r.risks} riscos, ${r.questions} questionamentos).`);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  async compare(): Promise<void> {
    if (!this.from() || !this.to()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      this.comparison.set(await this.api.deliveryComparison(this.opportunity()!.id, this.scope(), this.from(), this.to()));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async suggestEffects(): Promise<void> {
    try {
      await this.api.requestChangeEffects(this.opportunity()!.id, this.scope(), this.from(), this.to());
      this.notice.set('Sugestão de efeitos na fila. Compare de novo em alguns instantes para ver o resultado.');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected setFilter<K extends keyof Filter>(key: K, value: Filter[K]): void {
    this.filter.update((f) => ({ ...f, [key]: value }));
  }

  protected passagesCount(): number {
    return this.comparison()?.changed.reduce((s, c) => s + c.passages.length, 0) ?? 0;
  }
}
