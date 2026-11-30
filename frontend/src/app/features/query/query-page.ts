import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { Citation, KnowledgeFilterOptions, KnowledgeQuery } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { DOCUMENT_KIND_LABEL, PERIOD_LABEL, answerParts, citationLabel, citationSource, toFilters, type FilterForm, type Period } from './query';

interface Message { query: KnowledgeQuery; translation: string | null; translating: boolean; error: string | null }

/**
 * Consulta (docs/prototipo-telas.md, seção 6): pergunta à base com filtros, resposta em português com as chamadas
 * numeradas e as citações ligadas ao painel de origem. Sem fonte, a resposta diz que não encontrou.
 */
@Component({
  selector: 'app-query-page',
  imports: [FormsModule, SourceDirective],
  templateUrl: './query-page.html',
  styleUrl: './query-page.css',
})
export class QueryPage implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly options = signal<KnowledgeFilterOptions | null>(null);
  protected readonly form = signal<FilterForm>({ opportunityId: '', client: '', kind: '', voltageKv: '', period: 'any', currentOnly: true });
  protected readonly messages = signal<Message[]>([]);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Idioma em que as respostas são mostradas. */
  protected readonly language = signal<'pt' | 'es'>('pt');
  protected readonly languageLabel = computed(() => (this.language() === 'pt' ? 'Ver em espanhol' : 'Ver em português'));
  protected readonly kindLabel = DOCUMENT_KIND_LABEL;
  protected readonly periods = Object.entries(PERIOD_LABEL) as [Period, string][];
  protected readonly f = { citationLabel, citationSource, answerParts };

  ngOnInit(): void {
    const o = this.opportunity();
    if (o) this.form.update((f) => ({ ...f, opportunityId: o.id }));
    this.api.knowledgeFilters().then((x) => this.options.set(x), (e) => this.error.set(errorMessage(e)));
  }

  setFilter<K extends keyof FilterForm>(key: K, value: FilterForm[K]): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  async send(): Promise<void> {
    const question = this.draft().trim();
    if (!question || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    try {
      const query = await this.api.ask(question, toFilters(this.form()));
      const message: Message = { query, translation: null, translating: false, error: null };
      this.messages.update((m) => [...m, message]);
      this.draft.set('');
      if (this.language() === 'es') void this.translate(message);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.sending.set(false);
    }
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.send();
    }
  }

  toggleLanguage(): void {
    const next = this.language() === 'pt' ? 'es' : 'pt';
    this.language.set(next);
    if (next === 'es') for (const m of this.messages()) if (m.query.found && !m.translation) void this.translate(m);
  }

  private async translate(m: Message): Promise<void> {
    if (!m.query.found) return;
    this.patch(m, { translating: true, error: null });
    try {
      const t = await this.api.translateAnswer(m.query.id, 'es');
      this.patch(m, { translation: t.text, translating: false });
    } catch (e) {
      this.patch(m, { translating: false, error: errorMessage(e) });
    }
  }

  private patch(m: Message, change: Partial<Message>): void {
    this.messages.update((list) => list.map((x) => (x.query.id === m.query.id ? { ...x, ...change } : x)));
  }

  protected answerOf(m: Message): string {
    return this.language() === 'es' && m.translation ? m.translation : m.query.answer;
  }

  protected citation(m: Message, n: number): Citation | undefined {
    return m.query.citations.find((c) => c.number === n);
  }
}
