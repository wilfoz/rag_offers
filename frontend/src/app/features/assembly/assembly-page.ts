import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { AssemblyView, ClientModelKind, OpportunityFile, PriceModelsView, PriceSuggestion, ProposalDraft } from '../../core/api/api.types';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';
import { SourceDirective } from '../../core/source-panel/source.directive';
import { formatDateTime, formatNumber, formatPlainDate } from '../../shared/formatting/formatting';
import { offerSource, plural } from '../project/project';
import {
  CHANGE_LABEL, FILE_KIND_LABEL, SUGGESTION_LABEL, complementaryCandidates, draftPendings, factSource, fieldCount, fieldLabel, latestDraft, modelSource,
} from './assembly';

const FILE_PAGE = 50;

/**
 * Tela Montar proposta (passos 6 a 8): templates marcados, planilha de preços e cronograma no modelo do cliente,
 * histograma, pasta de destino, arquivos complementares e revisões. A proposta montada é minuta até o orçamentista
 * aprovar; quando a oportunidade já tem proposta entregue, a tela não monta nada.
 */
@Component({
  selector: 'app-assembly-page',
  imports: [FormsModule, RouterLink, SourceDirective],
  templateUrl: './assembly-page.html',
})
export class AssemblyPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  protected readonly opportunity = inject(CurrentOpportunity).value;
  protected readonly scope = signal('');
  protected readonly view = signal<AssemblyView | null>(null);
  protected readonly models = signal<PriceModelsView | null>(null);
  protected readonly files = signal<OpportunityFile[]>([]);
  protected readonly folder = signal('');
  protected readonly chosenDoc = signal<Record<ClientModelKind, string>>({ prices: '', schedule: '' });
  protected readonly complementary = signal<Set<string>>(new Set());
  protected readonly fileFilter = signal('');
  protected readonly fileLimit = signal(FILE_PAGE);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly f = { formatDateTime, formatPlainDate, formatNumber, plural, offerSource, factSource, modelSource, fieldLabel, fieldCount };
  protected readonly labels = { file: FILE_KIND_LABEL, change: CHANGE_LABEL, suggestion: SUGGESTION_LABEL };

  protected readonly latest = computed(() => latestDraft(this.view()?.drafts ?? []));
  protected readonly pendings = computed(() => { const d = this.latest(); return d ? draftPendings(d) : []; });
  protected readonly delivered = computed(() => (this.view()?.delivered.length ?? 0) > 0);
  protected readonly blocker = computed(() => {
    const v = this.view();
    if (!v) return 'Carregando';
    if (v.delivered.length) return 'A oportunidade já tem proposta entregue';
    if (!v.workbook) return 'Sem planilha de custo vigente extraída: indique e extraia a planilha antes de montar';
    if (!v.templates.PT || !v.templates.PC) return 'Templates marcados não encontrados em templates/marcadores';
    return null;
  });
  protected readonly candidates = computed(() => {
    const q = this.fileFilter().trim().toLowerCase();
    return complementaryCandidates(this.files(), this.scope()).filter((x) => !q || x.path.toLowerCase().includes(q));
  });
  protected readonly modelsInProgress = computed(() => (this.models()?.models ?? []).some((m) => m.model?.status === 'suggesting'));

  ngOnInit(): void {
    void this.load();
    const o = this.opportunity();
    if (o) this.api.files(o.id).then((x) => this.files.set(x), (e) => this.error.set(errorMessage(e)));
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  async load(scope = this.scope()): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    try {
      const v = await this.api.assembly(o.id, scope);
      this.view.set(v);
      this.scope.set(v.scope);
      this.folder.set(v.defaultFolder);
      await this.loadModels();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  selectScope(scope: string): void {
    this.complementary.set(new Set());
    this.notice.set(null);
    this.error.set(null);
    void this.load(scope);
  }

  /** Modelos do cliente e sugestões; enquanto alguma sugestão estiver em andamento, consulta de novo. */
  async loadModels(): Promise<void> {
    const o = this.opportunity();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!o) return;
    try {
      const m = await this.api.priceModels(o.id, this.scope());
      this.models.set(m);
      this.chosenDoc.set({
        prices: m.models.find((x) => x.kind === 'prices')?.model?.document.documentId ?? '',
        schedule: m.models.find((x) => x.kind === 'schedule')?.model?.document.documentId ?? '',
      });
      if (this.modelsInProgress()) this.timer = setTimeout(() => void this.loadModels(), 3000);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  setChosen(kind: ClientModelKind, documentId: string): void {
    this.chosenDoc.update((c) => ({ ...c, [kind]: documentId }));
  }

  async chooseModel(kind: ClientModelKind): Promise<void> {
    const o = this.opportunity(), documentId = this.chosenDoc()[kind];
    if (!o || !documentId) return;
    await this.run(async () => {
      await this.api.choosePriceModel(o.id, { scope: this.scope(), kind, documentId });
      await this.loadModels();
    });
  }

  async suggest(modelId: string): Promise<void> {
    await this.run(async () => {
      await this.api.suggestPriceMapping(modelId);
      this.notice.set('Sugestões pedidas ao modelo. Cada sugestão precisa da confirmação do orçamentista para ser gravada.');
      await this.loadModels();
    });
  }

  async decide(s: PriceSuggestion, status: PriceSuggestion['status']): Promise<void> {
    await this.run(async () => {
      const updated = await this.api.decidePriceSuggestion(s.id, status);
      this.models.update((m) => m && ({
        ...m, models: m.models.map((x) => x.model?.id === s.modelId ? { ...x, model: { ...x.model, suggestions: x.model.suggestions.map((y) => (y.id === s.id ? updated : y)) } } : x),
      }));
    });
  }

  toggleFile(id: string, on: boolean): void {
    this.complementary.update((set) => { const n = new Set(set); if (on) n.add(id); else n.delete(id); return n; });
  }

  /** Preenche de novo os campos da página pelos documentos (por exemplo, depois de uma nova remessa analisada). */
  async refillFields(): Promise<void> {
    const o = this.opportunity();
    if (!o) return;
    await this.run(async () => {
      const r = await this.api.fillProjectFields(o.id, this.scope());
      this.notice.set(r.created ? 'Preenchimento dos campos pelos documentos posto na fila. Gere a revisão depois que ele terminar (página do projeto).' : 'O preenchimento dos campos já está em andamento.');
    });
  }

  /** Monta a próxima revisão na pasta de destino, com os arquivos complementares indicados. */
  async assemble(): Promise<void> {
    const o = this.opportunity();
    if (!o || this.blocker()) return;
    await this.run(async () => {
      const r = await this.api.assemble(o.id, { scope: this.scope(), folder: this.folder().trim() || undefined, complementaryFileIds: [...this.complementary()] });
      const c = fieldCount(r.draft);
      this.complementary.set(new Set());
      await this.load();
      this.notice.set(`Minuta R${r.draft.revision} gravada em ${r.folder}: ${c.filled} de ${c.total} campos com fonte. A minuta segue para revisão do orçamentista.`);
    });
  }

  async approve(d: ProposalDraft): Promise<void> {
    await this.run(async () => {
      await this.api.approveDraft(d.id);
      await this.load();
      this.notice.set(`Revisão R${d.revision} aprovada. A entrega ao cliente é registrada no Controle de Ofertas.`);
    });
  }

  fileUrl(d: ProposalDraft, name: string): string {
    return this.api.draftFileUrl(d.id, name);
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try { await fn(); } catch (e) { this.error.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
}
