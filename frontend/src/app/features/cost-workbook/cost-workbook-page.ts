import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { CostScope, CostStudy, CostVersion, ExtractionReview } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import type { DocumentSource } from '../../core/source-panel/source';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { findingKindLabel, formatDateTime, formatSize, reidiLabel, scopeLabel } from '../../shared/formatting/formatting';
import { extractionState, initialLoadNote, reviewRows } from './extraction-review';
import { buildSelection, initialChoice, type VersionChoice } from './selection';

/**
 * Tela Planilha vigente (passo 2): versões do "Calculo LT" na pasta, escolha da vigente e
 * indicação das versões com e sem REIDI. O sistema lista; quem escolhe é o orçamentista.
 * Confirmada a indicação, a planilha vigente é extraída (somente leitura) e a conferência da extração
 * mostra linhas, abas lidas, erros de fórmula, identificação, extensão e recálculo (add-cost-workbook-extraction).
 */
@Component({
  selector: 'app-cost-workbook-page',
  imports: [FormsModule, RouterLink, SourceDirective],
  templateUrl: './cost-workbook-page.html',
})
export class CostWorkbookPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly costStudy = signal<CostStudy | null>(null);
  protected readonly scope = signal<string>('');
  protected readonly choice = signal<VersionChoice>({ current: null, withReidi: null, withoutReidi: null });
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly f = { formatDateTime, formatSize, scopeLabel, reidiLabel, findingKindLabel };
  protected readonly review = signal<ExtractionReview | null>(null);
  protected readonly state = computed(() => extractionState(this.review()));
  protected readonly initialLoadNote = computed(() => initialLoadNote(this.review()));
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Linhas do bloco de conferência, da última extração concluída da vigente. */
  protected readonly rows = computed(() => {
    const e = this.review()?.extraction;
    if (!e?.summary || e.status !== 'completed') return [];
    const v = this.activeScope()?.versions.find((x) => x.id === e.fileId);
    return reviewRows(e.summary, { id: e.fileId, path: v?.path ?? e.filePath ?? e.fileName },
      this.currentLabel(), e.finishedAt);
  });

  protected readonly activeScope = computed<CostScope | null>(() =>
    this.costStudy()?.scopes.find((s) => s.scope === this.scope()) ?? null);

  /** A escolha difere do que está gravado. */
  protected readonly changed = computed(() => {
    const a = this.activeScope();
    if (!a) return false;
    const saved = initialChoice(a.selection);
    const c = this.choice();
    return saved.current !== c.current || saved.withReidi !== c.withReidi || saved.withoutReidi !== c.withoutReidi;
  });

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  async load(scope?: string): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      const study = await this.api.costStudy(o.id);
      this.costStudy.set(study);
      this.selectScope(scope ?? study.scopes[0]?.scope ?? '');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  selectScope(scope: string): void {
    this.scope.set(scope);
    this.choice.set(initialChoice(this.activeScope()?.selection ?? []));
    this.error.set(null);
    this.notice.set(null);
    void this.loadReview();
  }

  /** Busca a conferência; enquanto a extração estiver na fila ou em execução, consulta de novo. */
  async loadReview(): Promise<void> {
    const o = this.opportunity();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!o || !this.activeScope()) { this.review.set(null); return; }
    const scope = this.scope();
    try {
      const r = await this.api.extractionReview(o.id, scope);
      if (scope !== this.scope()) return;
      this.review.set(r);
      if (extractionState(r).inProgress) this.timer = setTimeout(() => void this.loadReview(), 2000);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  /** Põe na fila a extração da vigente gravada. */
  async extract(force = false): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      await this.api.requestExtraction(o.id, this.scope(), force);
      await this.loadReview();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private currentLabel(): string {
    const current = this.activeScope()?.selection.find((s) => s.role === 'current');
    return current ? `Vigente, ${reidiLabel(current.reidi)}` : 'Vigente';
  }

  change(field: keyof VersionChoice, value: string | null): void {
    this.choice.update((c) => ({ ...c, [field]: value || null }));
    this.notice.set(null);
  }

  async confirm(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    const r = buildSelection(this.scope(), this.choice());
    if ('error' in r) { this.error.set(r.error); return; }
    this.saving.set(true);
    this.error.set(null);
    try {
      const study = await this.api.selectCostStudy(o.id, r.selection);
      this.costStudy.set(study);
      this.selectScope(this.scope());
      this.notice.set('Indicação gravada. A extração da planilha vigente foi posta na fila.');
      await this.extract();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  /** Etiqueta da versão conforme a indicação gravada. */
  versionTag(v: CostVersion): string | null {
    const s = this.activeScope()?.selection.find((x) => x.fileId === v.id);
    if (!s) return null;
    return s.role === 'current' ? `Vigente · ${reidiLabel(s.reidi)}` : `Variante · ${reidiLabel(s.reidi)}`;
  }

  versionSource(v: CostVersion): DocumentSource {
    return {
      kind: 'document',
      title: 'Versão da planilha de custo',
      value: v.name,
      file: { id: v.id, path: v.path },
      location: `Pasta ${v.folder} · modificada em ${formatDateTime(v.modifiedAt)} · ${formatSize(v.size)}`,
      delivery: v.revision ? `Revisão ${v.revision}, lida do nome do arquivo` : 'Revisão não identificada no nome',
    };
  }
}
