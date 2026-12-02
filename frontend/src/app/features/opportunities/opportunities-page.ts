import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { AnalysisStatus, FolderListing, Opportunity, RootFolder } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import {
  ANALYSIS_STATUS_LABEL,
  currentSelectionSummary,
  formatDate,
  formatDateTime,
  formatNumber,
  opportunityLabel,
} from '../../shared/formatting/formatting';

const ANALYSIS_STATUS_CLASS: Record<AnalysisStatus, string> = {
  analyzed: 'tag-accent', changed: 'tag-accent-2', analyzing: 'tag-neutral', not_analyzed: 'tag-neutral',
};

/** Tela Oportunidades (passos 1 a 3): pastas registradas, último inventário e lista das oportunidades. */
@Component({
  selector: 'app-opportunities-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './opportunities-page.html',
})
export class OpportunitiesPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  protected readonly rootFolders = signal<RootFolder[]>([]);
  protected readonly opportunities = signal<Opportunity[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly statusFilter = signal<AnalysisStatus | ''>('');
  protected readonly dialogOpen = signal(false);
  protected readonly path = signal('');
  /** Navegação pelas pastas do servidor (add-folder-browser). */
  protected readonly listing = signal<FolderListing | null>(null);
  protected readonly browsing = signal(false);
  protected readonly registerError = signal<string | null>(null);
  protected readonly registering = signal(false);
  protected readonly ANALYSIS_STATUS_LABEL = ANALYSIS_STATUS_LABEL;
  protected readonly ANALYSIS_STATUS_CLASS = ANALYSIS_STATUS_CLASS;
  protected readonly statuses = Object.keys(ANALYSIS_STATUS_LABEL) as AnalysisStatus[];
  protected readonly f = { formatDate, formatDateTime, formatNumber, opportunityLabel, currentSelectionSummary };
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLocaleLowerCase('pt-BR');
    const s = this.statusFilter();
    return this.opportunities().filter((o) =>
      (!s || o.analysisStatus === s) &&
      (!q || [o.code, o.client, o.project, o.folder].some((x) => x?.toLocaleLowerCase('pt-BR').includes(q))));
  });

  protected readonly counts = computed(() => {
    const l = this.opportunities();
    return { proposals: l.filter((o) => o.category === 'proposal').length, auctionStudies: l.filter((o) => o.category === 'auction_study').length,
      nonStandard: l.filter((o) => o.category === 'non_standard').length };
  });

  protected readonly inProgress = computed(() =>
    this.rootFolders().some((p) => p.lastTask && (p.lastTask.status === 'pending' || p.lastTask.status === 'running')));

  constructor() {
    inject(CurrentOpportunity).value.set(null);
  }

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  async load(): Promise<void> {
    try {
      const [folders, opportunities] = await Promise.all([this.api.rootFolders(), this.api.opportunities()]);
      this.rootFolders.set(folders);
      this.opportunities.set(opportunities);
      this.error.set(null);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
    // Enquanto houver inventário na fila ou em execução, atualiza a tela.
    if (this.timer) clearTimeout(this.timer);
    if (this.inProgress()) this.timer = setTimeout(() => void this.load(), 2000);
  }

  openDialog(): void {
    this.registerError.set(null);
    this.path.set('');
    this.listing.set(null);
    this.dialogOpen.set(true);
    void this.browse('');
  }

  /** Abre uma pasta (caminho relativo à pasta de propostas montada); a pasta aberta é a que será registrada. */
  async browse(relative: string): Promise<void> {
    this.browsing.set(true);
    this.registerError.set(null);
    try {
      const l = await this.api.browseFolders(relative);
      this.listing.set(l);
      this.path.set(l.absolutePath);
    } catch (e) {
      this.registerError.set(errorMessage(e));
    } finally {
      this.browsing.set(false);
    }
  }

  async register(): Promise<void> {
    this.registering.set(true);
    this.registerError.set(null);
    try {
      await this.api.registerRootFolder(this.path());
      this.dialogOpen.set(false);
      await this.load();
    } catch (e) {
      this.registerError.set(errorMessage(e));
    } finally {
      this.registering.set(false);
    }
  }

  async checkForChanges(): Promise<void> {
    try {
      await Promise.all(this.rootFolders().map((p) => this.api.checkForChanges(p.id)));
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  unreadable(p: RootFolder): number {
    return p.lastInventory?.errors.length ?? 0;
  }
}
