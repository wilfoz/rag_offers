import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api/api.service';
import type { AttachResponse, OpportunityFile, ProposalDocumentsView, ProposalWorkbookView } from '../../core/api/api.types';
import { folderTree, selectableUnder, workbookScope, workbookStep } from './proposal-documents';

const POLL_MS = 5000;

/**
 * Estado da preparação da proposta na página do projeto (add-proposal-documents): planilha da proposta, documentos
 * anexados e o diálogo "Anexar documentos". Fornecido pela página; o bloco e a seção compartilham o mesmo estado.
 */
@Injectable()
export class ProposalPreparationStore implements OnDestroy {
  private readonly api = inject(ApiService);
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Chamado depois de anexar, retirar ou terminar a fila: a página recarrega a oportunidade e os arquivos. */
  onChanged: () => void = () => undefined;

  readonly opportunityId = signal<string | null>(null);
  readonly scope = signal('');
  readonly workbook = signal<ProposalWorkbookView | null>(null);
  readonly docs = signal<ProposalDocumentsView | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly templateChoice = signal('');
  readonly confirmDetach = signal<string | null>(null);

  // Diálogo "Anexar documentos".
  readonly dialogOpen = signal(false);
  readonly files = signal<OpportunityFile[]>([]);
  readonly filesLoading = signal(false);
  readonly search = signal('');
  readonly selected = signal<Set<string>>(new Set());
  readonly expanded = signal<Set<string>>(new Set());
  readonly attaching = signal(false);
  readonly result = signal<AttachResponse | null>(null);
  readonly dialogError = signal<string | null>(null);

  readonly scopeWorkbook = computed(() => workbookScope(this.workbook(), this.scope()));
  readonly step = computed(() => workbookStep(this.scopeWorkbook(), this.workbook()?.templates.length ?? 0));
  readonly tree = computed(() => folderTree(this.files(), this.search()));
  readonly inQueue = computed(() => this.docs()?.summary.queued ?? 0);

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  async load(opportunityId: string, scope: string): Promise<void> {
    this.opportunityId.set(opportunityId);
    this.scope.set(scope);
    await Promise.all([this.loadWorkbook(), this.loadDocs()]);
  }

  private async loadWorkbook(): Promise<void> {
    const id = this.opportunityId();
    if (!id) return;
    try {
      const w = await this.api.proposalWorkbook(id);
      this.workbook.set(w);
      if (!w.templates.some((t) => t.name === this.templateChoice())) this.templateChoice.set(w.templates[0]?.name ?? '');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private async loadDocs(): Promise<void> {
    const id = this.opportunityId();
    if (!id) return;
    const before = this.inQueue();
    try {
      this.docs.set(await this.api.proposalDocuments(id));
      this.error.set(null);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
    // Atualiza sozinha enquanto houver documento na fila; ao esvaziar, a página recarrega a oportunidade.
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.inQueue() > 0) this.timer = setTimeout(() => void this.loadDocs(), POLL_MS);
    if (before > 0 && this.inQueue() !== before) this.onChanged();
  }

  async chooseTemplate(): Promise<void> {
    const id = this.opportunityId(), name = this.templateChoice();
    if (!id || !name) return;
    await this.run(async () => this.workbook.set(await this.api.chooseCostTemplate(id, this.scopeWorkbook()?.scope ?? this.scope(), name)));
  }

  async removeTemplate(): Promise<void> {
    const id = this.opportunityId();
    if (!id) return;
    await this.run(async () => this.workbook.set(await this.api.removeCostTemplate(id, this.scopeWorkbook()?.scope ?? this.scope())));
  }

  async detach(fileId: string): Promise<void> {
    const id = this.opportunityId();
    if (!id) return;
    await this.run(async () => {
      await this.api.detachDocument(id, fileId);
      this.confirmDetach.set(null);
      await this.loadDocs();
      this.onChanged();
    });
  }

  async openDialog(): Promise<void> {
    const id = this.opportunityId();
    if (!id) return;
    this.dialogOpen.set(true);
    this.result.set(null);
    this.dialogError.set(null);
    this.selected.set(new Set());
    this.search.set('');
    this.expanded.set(new Set());
    this.filesLoading.set(true);
    try {
      this.files.set(await this.api.files(id));
    } catch (e) {
      this.dialogError.set(errorMessage(e));
    } finally {
      this.filesLoading.set(false);
    }
  }

  closeDialog(): void {
    if (!this.attaching()) this.dialogOpen.set(false);
  }

  toggleFile(fileId: string, on: boolean): void {
    const s = new Set(this.selected());
    if (on) s.add(fileId); else s.delete(fileId);
    this.selected.set(s);
  }

  /** Escolhe ou desfaz a escolha dos arquivos escolhíveis da pasta e das subpastas; com busca, só os encontrados. */
  toggleFolder(folder: string, on: boolean): void {
    const s = new Set(this.selected());
    for (const f of selectableUnder(this.files(), folder, this.search())) { if (on) s.add(f.id); else s.delete(f.id); }
    this.selected.set(s);
  }

  folderState(folder: string): 'all' | 'some' | 'none' | 'empty' {
    const files = selectableUnder(this.files(), folder, this.search());
    if (!files.length) return 'empty';
    const n = files.filter((f) => this.selected().has(f.id)).length;
    return n === 0 ? 'none' : n === files.length ? 'all' : 'some';
  }

  toggleExpanded(folder: string): void {
    const s = new Set(this.expanded());
    if (s.has(folder)) s.delete(folder); else s.add(folder);
    this.expanded.set(s);
  }

  async attach(): Promise<void> {
    const id = this.opportunityId();
    const ids = [...this.selected()];
    if (!id || !ids.length) return;
    this.attaching.set(true);
    this.dialogError.set(null);
    try {
      this.result.set(await this.api.attachDocuments(id, ids));
      this.selected.set(new Set());
      const [files] = await Promise.all([this.api.files(id), this.loadDocs()]);
      this.files.set(files);
      this.onChanged();
    } catch (e) {
      this.dialogError.set(errorMessage(e));
    } finally {
      this.attaching.set(false);
    }
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await work();
      this.error.set(null);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
