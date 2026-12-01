import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { Opportunity, OpportunityFile } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { LAST_PAGE_KEY, PAGES } from '../../core/layout/pages';
import { ANALYSIS_STATUS_LABEL, currentSelectionSummary, formatDateTime, formatNumber } from '../../shared/formatting/formatting';

interface SectionRow { section: string; total: number; added: number; changed: number; outOfScope: number; cloudOnly: number }

/**
 * Oportunidade aberta enquanto a página do projeto não existe (app-shell, cenário "Página do projeto
 * ainda não disponível"): a oportunidade fica no cabeçalho e aqui aparece o resumo do inventário.
 */
@Component({
  selector: 'app-overview',
  imports: [RouterLink],
  template: `
    @if (opportunity(); as o) {
      <main class="pagina">
        <div class="head">
          <div>
            <div class="kicker">{{ o.code ?? o.folder }} · {{ o.category === 'auction_study' ? 'Estudo de leilão' : o.projectType ?? 'Oportunidade' }}</div>
            <h1 class="titulo">{{ o.project ?? o.folder }}</h1>
            <p class="lead">A página do projeto ainda não está disponível nesta versão. Abaixo, o que o inventário encontrou na pasta da oportunidade.</p>
          </div>
          <div class="actions">
            <a class="btn btn-secondary" [routerLink]="['rfp']"><i class="ph-duotone ph-list-checks"></i>Análise do RFP</a>
            <a class="btn btn-secondary" [routerLink]="['assembly']"><i class="ph-duotone ph-file-plus"></i>Montar proposta</a>
            <a class="btn btn-secondary" [routerLink]="['forms']"><i class="ph-duotone ph-file-doc"></i>Fichas</a>
            <a class="btn btn-primary" [routerLink]="['cost-workbook']"><i class="ph-duotone ph-file-xls"></i>Planilha vigente</a>
          </div>
        </div>

        <section class="sec">
          <div class="side"><h3>Inventário</h3><div>Pasta somente leitura</div></div>
          <div class="body">
            <div class="row"><div class="k">Pasta</div><div class="v">{{ o.rootFolder }}/{{ o.folder }}</div></div>
            <div class="row"><div class="k">Cliente</div><div class="v">@if (o.client) { {{ o.client }} } @else { <span class="pend">Pendente · não consta no nome da pasta</span> }</div></div>
            <div class="row"><div class="k">Empreendimento</div><div class="v">@if (o.project) { {{ o.project }} } @else { <span class="pend">Pendente · não consta no nome da pasta</span> }</div></div>
            <div class="row"><div class="k">Arquivos</div><div class="v">{{ n(o.files) }} · {{ n(o.outOfScope) }} fora da análise · {{ n(o.cloudOnly) }} apenas na nuvem</div></div>
            <div class="row"><div class="k">Análise</div><div class="v">{{ analysisStatusLabel[o.analysisStatus] }} · {{ n(o.pending) }} arquivos a analisar
              @if (o.lastAnalysisAt) { · última em {{ formatDateTime(o.lastAnalysisAt) }} }</div></div>
            <div class="row"><div class="k">Planilha vigente</div><div class="v">
              @if (currentSelection(o); as v) { {{ v }} } @else if (o.costVersions) { <span class="pend">Não indicada · {{ o.costVersions }} versões na pasta</span> }
              @else { <span class="pend">Sem planilha de custo na pasta</span> }</div></div>
          </div>
        </section>

        <section class="sec">
          <div class="side"><h3>Arquivos por seção</h3><div>Situação no último inventário</div></div>
          <div class="body">
            @if (error(); as e) { <p class="erro">{{ e }}</p> }
            <table class="table">
              <thead><tr><th>Seção</th><th class="num">Arquivos</th><th class="num">Novos</th><th class="num">Alterados</th><th class="num">Fora da análise</th><th class="num">Apenas na nuvem</th></tr></thead>
              <tbody>
                @for (l of sections(); track l.section) {
                  <tr><td>{{ l.section }}</td><td class="num">{{ n(l.total) }}</td><td class="num">{{ n(l.added) }}</td><td class="num">{{ n(l.changed) }}</td>
                    <td class="num">{{ n(l.outOfScope) }}</td><td class="num">{{ n(l.cloudOnly) }}</td></tr>
                } @empty {
                  <tr><td colspan="6"><span class="pend">Nenhum arquivo inventariado.</span></td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </main>
    }
  `,
})
export class Overview implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly pages = inject(PAGES);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly files = signal<OpportunityFile[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly analysisStatusLabel = ANALYSIS_STATUS_LABEL;
  protected readonly n = formatNumber;
  protected readonly formatDateTime = formatDateTime;
  protected readonly currentSelection = (o: Opportunity) => currentSelectionSummary(o.selections);

  protected readonly sections = computed<SectionRow[]>(() => {
    const m = new Map<string, SectionRow>();
    for (const file of this.files()) {
      const s = file.section ?? '(raiz da oportunidade)';
      const row = m.get(s) ?? { section: s, total: 0, added: 0, changed: 0, outOfScope: 0, cloudOnly: 0 };
      row.total++;
      if (file.state === 'new') row.added++;
      if (file.state === 'changed') row.changed++;
      if (file.analysisStatus === 'out_of_scope') row.outOfScope++;
      if (file.analysisStatus === 'cloud_only') row.cloudOnly++;
      m.set(s, row);
    }
    return [...m.values()];
  });

  ngOnInit(): void {
    const o = this.opportunity();
    if (!o) return;
    // A última página aberta é lembrada entre visitas, se já estiver disponível.
    let lastPage: string | null = null;
    try { lastPage = localStorage.getItem(LAST_PAGE_KEY); } catch { /* sem armazenamento */ }
    if (lastPage && this.pages.some((p) => p.id === lastPage && p.available)) {
      void this.router.navigate(['/opportunities', o.id, lastPage], { replaceUrl: true });
      return;
    }
    // Abrir a oportunidade abre a página do projeto, quando disponível (app-shell, "Abrir oportunidade").
    if (this.pages.some((p) => p.id === 'project' && p.available)) {
      void this.router.navigate(['/opportunities', o.id, 'project'], { replaceUrl: true });
      return;
    }
    this.api.files(o.id).then((f) => this.files.set(f), (e) => this.error.set(errorMessage(e)));
  }
}
