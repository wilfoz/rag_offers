import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { AssemblyView, ClimatePointView, ClimateView, OpportunityFile, ProjectField, ProjectPageView, ProjectSectionId } from '../../core/api/api.types';
import { draftFile, draftPendings, fieldCount, latestDraft } from '../assembly/assembly';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { ProposalDocumentsSection } from './proposal-documents-section';
import { ProposalPreparationBlock } from './proposal-preparation-block';
import { ProposalPreparationStore } from './proposal-preparation.store';
import { ANALYSIS_STATUS_LABEL, formatDateTime, formatNumber, formatPlainDate } from '../../shared/formatting/formatting';
import {
  MONTH_SHORT, RESULT_LABEL, SECTION_LABEL, bars, climateSource, commentSource, deliveryCount, fileStatus, filesInScope, monthNames, offerSource, plural,
  scopeColumns, workbookCell,
} from './project';

const FIELD_SECTIONS: ProjectSectionId[] = ['general', 'engineering'];
const FILE_PAGE = 100;

/**
 * Página do projeto (protótipo, seção 3): informações gerais, engenharia, escopo, condições comerciais, histórico
 * climático, situação da proposta e documentos-fonte. Cada valor abre a origem no painel lateral; o campo sem
 * fonte aparece pendente, com o motivo. No topo, a preparação da proposta: planilha da proposta e documentos anexados,
 * os únicos analisados (add-proposal-documents).
 */
@Component({
  selector: 'app-project-page',
  imports: [RouterLink, SourceDirective, ProposalPreparationBlock, ProposalDocumentsSection],
  providers: [ProposalPreparationStore],
  templateUrl: './project-page.html',
  styleUrl: './project-page.css',
})
export class ProjectPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly current = inject(CurrentOpportunity);
  protected readonly preparation = inject(ProposalPreparationStore);
  protected readonly opportunity = this.current.value;
  protected readonly scope = signal('');
  protected readonly view = signal<ProjectPageView | null>(null);
  protected readonly assembly = signal<AssemblyView | null>(null);
  /** Última revisão montada da proposta (add-proposal-assembly). */
  protected readonly draft = computed(() => latestDraft(this.assembly()?.drafts ?? []));
  protected readonly draftPendings = computed(() => { const d = this.draft(); return d ? draftPendings(d) : []; });
  protected readonly draftCount = computed(() => { const d = this.draft(); return d ? fieldCount(d) : null; });
  protected readonly draftFile = draftFile;
  protected readonly climate = signal<ClimateView | null>(null);
  protected readonly files = signal<OpportunityFile[]>([]);
  protected readonly routes = signal<Set<string>>(new Set());
  protected readonly choosingRoutes = signal(false);
  protected readonly fileFilter = signal('');
  protected readonly fileLimit = signal(FILE_PAGE);
  protected readonly error = signal<string | null>(null);
  protected readonly climateError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly climateBusy = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly f = { bars, climateSource, commentSource, monthNames, offerSource, plural, workbookCell, formatDateTime, formatPlainDate, formatNumber, fileStatus };
  protected readonly labels = { section: SECTION_LABEL, result: RESULT_LABEL, analysis: ANALYSIS_STATUS_LABEL, months: MONTH_SHORT };
  protected readonly fieldSections = FIELD_SECTIONS;

  protected readonly sectionOf = (id: ProjectSectionId) => this.view()?.sections.find((s) => s.id === id) ?? { id, fields: 0, pending: 0 };
  protected readonly fieldsOf = (id: ProjectSectionId) => (this.view()?.fields ?? []).filter((x) => x.section === id);
  protected readonly columns = computed(() => scopeColumns(this.view()?.fields ?? []));
  protected readonly scopeMatrixPending = computed(() => (this.view()?.fields ?? []).find((x) => x.key === 'scope_matrix') ?? null);
  protected readonly running = computed(() => ['queued', 'running'].includes(this.view()?.fieldRun?.status ?? ''));
  protected readonly title = computed(() => {
    const v = this.view(), o = this.opportunity();
    const project = v?.fields.find((x) => x.key === 'project' && x.status === 'filled')?.value;
    return project ?? o?.project ?? o?.folder ?? '';
  });
  protected readonly scopedFiles = computed(() => filesInScope(this.files(), this.scope()));
  protected readonly fileStatuses = computed(() => [...new Set(this.scopedFiles().map((x) => fileStatus(x).label))].sort());
  protected readonly shownFiles = computed(() => {
    const filter = this.fileFilter();
    return this.scopedFiles().filter((x) => !filter || fileStatus(x).label === filter);
  });
  protected readonly clientDeliveries = computed(() => deliveryCount(this.scopedFiles().filter((x) => /cliente/i.test(x.section ?? ''))));
  /** Nenhum documento anexado analisado: a página orienta a preparar a proposta (sem análise da oportunidade inteira). */
  protected readonly unanalyzed = computed(() => {
    const o = this.opportunity();
    return !!o && o.analysisStatus !== 'analyzing' && o.analyzed === 0;
  });

  ngOnInit(): void {
    // Anexar, retirar ou terminar a fila muda as contagens da oportunidade e a marca de anexado dos arquivos.
    this.preparation.onChanged = () => void this.reloadOpportunity();
    void this.selectScope(this.scope());
    this.loadFiles();
  }

  private loadFiles(): void {
    const o = this.opportunity();
    if (o) this.api.files(o.id).then((x) => this.files.set(x), (e) => this.error.set(errorMessage(e)));
  }

  private async reloadOpportunity(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      this.current.value.set(await this.api.opportunity(o.id));
    } catch (e) {
      this.error.set(errorMessage(e));
    }
    this.loadFiles();
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  async selectScope(scope: string): Promise<void> {
    this.scope.set(scope);
    this.fileLimit.set(FILE_PAGE);
    // A página devolve o escopo efetivo (o primeiro lote, num estudo de leilão sem lote escolhido); o clima segue esse escopo.
    await this.load();
    const o = this.opportunity();
    await Promise.all([this.loadClimate(), this.loadAssembly(), o ? this.preparation.load(o.id, this.scope()) : null]);
  }

  private async loadAssembly(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      this.assembly.set(await this.api.assembly(o.id, this.scope()));
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected draftUrl(name: string): string {
    const d = this.draft();
    return d ? this.api.draftFileUrl(d.id, name) : '';
  }

  async approveDraft(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    this.busy.set(true);
    try {
      await this.api.approveDraft(d.id);
      await this.loadAssembly();
      this.notice.set(`Revisão R${d.revision} aprovada. A entrega ao cliente é registrada no Controle de Ofertas.`);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      const v = await this.api.projectPage(o.id, this.scope());
      this.view.set(v);
      this.scope.set(v.scope);
      this.error.set(null);
      if (this.timer) clearTimeout(this.timer);
      if (this.running()) this.timer = setTimeout(() => void this.load(), 5000);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private async loadClimate(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      const c = await this.api.climate(o.id, this.scope());
      this.setClimate(c);
    } catch (e) {
      this.climateError.set(errorMessage(e));
    }
  }

  private setClimate(c: ClimateView): void {
    this.climate.set(c);
    this.climateError.set(null);
    const chosen = c.selection ? c.candidates.filter((x) => x.selected) : c.candidates.filter((x) => x.suggested);
    this.routes.set(new Set(chosen.map((x) => x.documentId)));
    this.choosingRoutes.set(!c.selection && c.candidates.length > 0);
  }

  protected toggleRoute(id: string, on: boolean): void {
    const s = new Set(this.routes());
    if (on) s.add(id); else s.delete(id);
    this.routes.set(s);
  }

  async fill(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    this.busy.set(true);
    try {
      const r = await this.api.fillProjectFields(o.id, this.scope());
      this.notice.set(r.created ? 'Preenchimento pelos documentos na fila: a página atualiza sozinha.' : 'Já há um preenchimento em andamento.');
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async confirmRoutes(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    this.climateBusy.set(true);
    try {
      await this.api.setClimateRoutes(o.id, this.scope(), [...this.routes()]);
      this.setClimate(await this.api.refreshClimate(o.id, this.scope()));
    } catch (e) {
      this.climateError.set(errorMessage(e));
      await this.loadClimate();
    } finally {
      this.climateBusy.set(false);
    }
  }

  async refreshClimate(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    this.climateBusy.set(true);
    try {
      this.setClimate(await this.api.refreshClimate(o.id, this.scope()));
    } catch (e) {
      this.climateError.set(errorMessage(e));
    } finally {
      this.climateBusy.set(false);
    }
  }

  protected pointTitle(p: ClimatePointView): string {
    const h = p.history;
    const years = h ? `${h.startDate.slice(0, 4)}–${h.endDate.slice(0, 4)}` : '';
    const where = p.distanceKm !== null ? `ponto a ${formatNumber(p.distanceKm)} km do eixo` : p.origin === 'municipalities' ? 'centro dos municípios' : 'ponto no meio do eixo';
    return `Open-Meteo · ${years} · ${where}`;
  }

  protected trackField = (_: number, x: ProjectField) => x.key;
}
