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

/**
 * Andamento da análise: documentos anexados analisados sobre os anexados analisáveis (fora os fora da análise e os só
 * na nuvem). Arquivos não anexados não são analisados e não contam (add-proposal-documents).
 */
export interface AnalysisProgress { done: number; analyzable: number; queued: number; percent: number }

export function analysisProgress(list: readonly Pick<Opportunity, 'attachedAnalyzable' | 'pending' | 'queued'>[]): AnalysisProgress {
  let analyzable = 0, done = 0, queued = 0;
  for (const o of list) {
    const a = Math.max(o.attachedAnalyzable, 0);
    analyzable += a;
    done += Math.max(a - o.pending, 0);
    queued += o.queued;
  }
  return { done, analyzable, queued, percent: analyzable ? Math.floor((done / analyzable) * 100) : 0 };
}

/** Intervalo de atualização da página: mais curto durante o inventário, mais longo durante a análise. */
const INVENTORY_POLL_MS = 2000;
const ANALYSIS_POLL_MS = 4000;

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
  /** Navegação pelas pastas do computador (add-native-folder-browse). */
  protected readonly listing = signal<FolderListing | null>(null);
  protected readonly browsing = signal(false);
  protected readonly registerError = signal<string | null>(null);
  protected readonly registering = signal(false);
  /** Vista do diálogo "Pastas de propostas" (add-root-folder-management): a lista das pastas ou o navegador para adicionar. */
  protected readonly view = signal<'list' | 'browse'>('list');
  /** Confirmação aberta numa linha da lista: remover a pasta ou apagar os dados dela. */
  protected readonly confirming = signal<{ id: string; kind: 'remove' | 'purge' } | null>(null);
  /** Nome digitado para confirmar o apagamento dos dados. */
  protected readonly purgeName = signal('');
  protected readonly acting = signal(false);
  protected readonly activeFolders = computed(() => this.rootFolders().filter((p) => !p.removedAt));
  protected readonly removedFolders = computed(() => this.rootFolders().filter((p) => !!p.removedAt));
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
    this.activeFolders().some((p) => p.lastTask && (p.lastTask.status === 'pending' || p.lastTask.status === 'running')));

  /** Resumo da análise em andamento (add-analysis-progress): oportunidades com arquivo na fila; null sem fila. */
  protected readonly analysis = computed(() => {
    const busy = this.opportunities().filter((o) => o.queued > 0);
    return busy.length ? { opportunities: busy.length, ...analysisProgress(busy) } : null;
  });

  protected progress(o: Opportunity): AnalysisProgress {
    return analysisProgress([o]);
  }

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
    // Enquanto houver inventário ou análise na fila ou em execução, atualiza a tela; para quando a fila esvazia.
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const delay = this.inProgress() ? INVENTORY_POLL_MS : this.analysis() ? ANALYSIS_POLL_MS : null;
    if (delay !== null) this.timer = setTimeout(() => void this.load(), delay);
  }

  /** Abre o diálogo "Pastas de propostas" na lista das pastas registradas. */
  openDialog(): void {
    this.registerError.set(null);
    this.confirming.set(null);
    this.view.set('list');
    this.dialogOpen.set(true);
  }

  /** "Adicionar pasta": abre o navegador em "Este computador". */
  addFolder(): void {
    this.registerError.set(null);
    this.confirming.set(null);
    this.path.set('');
    this.listing.set(null);
    this.view.set('browse');
    void this.browse('');
  }

  backToList(): void {
    this.registerError.set(null);
    this.view.set('list');
  }

  /** Abre a confirmação na linha da pasta (remover, ou apagar os dados de uma removida). */
  confirm(id: string, kind: 'remove' | 'purge'): void {
    this.registerError.set(null);
    this.purgeName.set('');
    this.confirming.set({ id, kind });
  }

  isConfirming(id: string, kind: 'remove' | 'purge'): boolean {
    const c = this.confirming();
    return !!c && c.id === id && c.kind === kind;
  }

  /** Remove (desativa) a pasta: os dados ficam guardados. */
  remove(p: RootFolder): Promise<void> {
    return this.act(() => this.api.removeRootFolder(p.id));
  }

  /** Reativa a pasta removida: registra de novo o mesmo caminho, e o inventário só reanalisa o que mudou. */
  reactivate(p: RootFolder): Promise<void> {
    return this.act(() => this.api.registerRootFolder(p.path));
  }

  /** Apaga os dados da pasta removida, com o nome digitado. */
  purge(p: RootFolder): Promise<void> {
    return this.act(() => this.api.purgeRootFolder(p.id, this.purgeName()));
  }

  private async act(op: () => Promise<unknown>): Promise<void> {
    this.acting.set(true);
    this.registerError.set(null);
    try {
      await op();
      this.confirming.set(null);
      await this.load();
    } catch (e) {
      this.registerError.set(errorMessage(e));
    } finally {
      this.acting.set(false);
    }
  }

  /** Abre uma pasta pelo caminho real ("" é "Este computador"); a pasta aberta é a que será registrada. */
  async browse(folderPath: string): Promise<void> {
    this.browsing.set(true);
    this.registerError.set(null);
    try {
      const l = await this.api.browseFolders(folderPath);
      this.listing.set(l);
      this.path.set(l.path ?? '');
    } catch (e) {
      this.registerError.set(errorMessage(e));
    } finally {
      this.browsing.set(false);
    }
  }

  /** Relê a pasta aberta, por exemplo depois de criar ou sincronizar uma pasta no computador. */
  refresh(): Promise<void> {
    return this.browse(this.listing()?.path ?? '');
  }

  async register(): Promise<void> {
    this.registering.set(true);
    this.registerError.set(null);
    try {
      await this.api.registerRootFolder(this.path());
      // Volta à lista, onde a pasta aparece com o inventário em andamento.
      this.view.set('list');
      await this.load();
    } catch (e) {
      this.registerError.set(errorMessage(e));
    } finally {
      this.registering.set(false);
    }
  }

  async checkForChanges(): Promise<void> {
    try {
      await Promise.all(this.activeFolders().map((p) => this.api.checkForChanges(p.id)));
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  unreadable(p: RootFolder): number {
    return p.lastInventory?.errors.length ?? 0;
  }
}
