import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { DashboardView } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { formatDateTime } from '../../shared/formatting/formatting';
import { cashBars, integer, kpiGroups, monthLabel, stackedColumns } from './dashboard';

/**
 * Dashboard da proposta (protótipo, seção 4): indicadores financeiros, fluxo de caixa, unitários, canteiros, KPIs de
 * atividade e histograma, no projeto e por linha. Cada número abre a origem; indisponível mostra o motivo.
 */
@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, SourceDirective],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly data = signal<DashboardView | null>(null);
  protected readonly scope = signal('');
  protected readonly selected = signal('project');
  protected readonly error = signal<string | null>(null);
  protected readonly f = { formatDateTime, integer, monthLabel };

  protected readonly view = computed(() => this.data()?.views.find((v) => v.key === this.selected()) ?? this.data()?.views[0] ?? null);
  protected readonly cash = computed(() => (this.view() ? cashBars(this.view()!.cashFlow) : []));
  protected readonly columns = computed(() => (this.view() ? stackedColumns(this.view()!.histogram) : []));
  protected readonly histMax = computed(() => Math.max(0, ...this.columns().map((c) => c.segments.reduce((s, x) => s + x.value, 0))));
  protected readonly kpis = computed(() => kpiGroups(this.view()?.kpis ?? []));

  ngOnInit(): void {
    void this.load('');
  }

  async load(scope: string): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      const d = await this.api.dashboard(o.id, scope);
      this.data.set(d);
      this.scope.set(d.scope);
      if (!d.views.some((v) => v.key === this.selected())) this.selected.set('project');
      this.error.set(null);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
