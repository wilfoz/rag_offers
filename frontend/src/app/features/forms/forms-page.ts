import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { FormId, FormRisk, FormsView } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { formatDateTime } from '../../shared/formatting/formatting';
import { RUN_STATUS_LABEL, fieldSummary, filledCount, generatedOf, keptRisks, originLabel } from './forms';

/**
 * Tela Fichas (passo 6): fichas FI.ELN.GEN-06.06 A, B e C em espanhol. Cada valor da base abre a origem; campos de
 * julgamento ficam para preenchimento manual; riscos propostos com a origem, que o orçamentista pode descartar.
 */
@Component({
  selector: 'app-forms-page',
  imports: [FormsModule, RouterLink, SourceDirective],
  templateUrl: './forms-page.html',
})
export class FormsPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly scope = signal('');
  protected readonly view = signal<FormsView | null>(null);
  protected readonly tab = signal<FormId>('A');
  protected readonly folder = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly f = { fieldSummary, filledCount, originLabel, formatDateTime };
  protected readonly runLabel = RUN_STATUS_LABEL;
  protected readonly current = computed(() => this.view()?.forms.find((x) => x.form === this.tab()) ?? null);
  protected readonly kept = computed(() => keptRisks(this.view()?.risks ?? []).length);
  protected readonly generated = computed(() => generatedOf(this.view()?.generated ?? [], this.tab()));
  protected readonly running = computed(() => ['queued', 'running'].includes(this.view()?.riskRun?.status ?? ''));

  ngOnInit(): void { void this.load(); }

  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  async load(scope = this.scope()): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    try {
      const v = await this.api.forms(o.id, scope);
      this.view.set(v);
      this.scope.set(v.scope);
      if (!this.folder()) this.folder.set(v.defaultFolder);
      if (this.running()) this.timer = setTimeout(() => void this.load(), 5000);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  selectScope(scope: string): void {
    this.folder.set('');
    this.notice.set(null);
    void this.load(scope);
  }

  async proposeRisks(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    await this.run(async () => {
      const r = await this.api.proposeFormRisks(o.id, this.scope());
      this.notice.set(r.created ? 'Proposta de riscos na fila: a tela atualiza sozinha.' : 'A proposta de riscos já está em andamento.');
      await this.load();
    });
  }

  async toggleRisk(r: FormRisk): Promise<void> {
    await this.run(async () => {
      const updated = await this.api.discardFormRisk(r.id, !r.discarded);
      this.view.update((v) => v && ({ ...v, risks: v.risks.map((x) => (x.id === r.id ? updated : x)) }));
    });
  }

  async generate(): Promise<void> {
    const o = this.opportunity(), form = this.tab();
    if (!o) return;
    await this.run(async () => {
      const g = await this.api.generateForm(o.id, { scope: this.scope(), form, folder: this.folder().trim() || undefined });
      await this.load();
      const filled = g.fields.filter((x) => x.status === 'filled').length;
      this.notice.set(`Ficha ${form} gravada em ${g.folder}: ${filled} de ${g.fields.length} campos com fonte, ${g.manual.length} manuais${form === 'A' ? '' : `, ${g.risks} riscos`}.`);
    });
  }

  fileUrl(id: string): string { return this.api.formFileUrl(id); }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try { await fn(); } catch (e) { this.error.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
}
