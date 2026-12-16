import { Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { attachmentLabel, formatDate, formatNumber, formatPlainDate } from '../../shared/formatting/formatting';
import { attachSummary, bySection, selectable } from './proposal-documents';
import { ProposalPreparationStore } from './proposal-preparation.store';

/**
 * Seção "Documentos da proposta" da página do projeto e diálogo "Anexar documentos" (add-proposal-documents). Anexar é
 * escolher arquivos já inventariados da oportunidade: nada é copiado nem alterado na pasta.
 */
@Component({
  selector: 'app-proposal-documents-section',
  imports: [FormsModule, NgTemplateOutlet],
  styleUrl: './proposal-documents.css',
  templateUrl: './proposal-documents-section.html',
})
export class ProposalDocumentsSection {
  protected readonly store = inject(ProposalPreparationStore);
  protected readonly sections = computed(() => bySection(this.store.docs()?.documents ?? []));
  protected readonly summaryLines = computed(() => { const r = this.store.result(); return r ? attachSummary(r) : []; });
  protected readonly f = { attachmentLabel, formatDate, formatNumber, formatPlainDate, selectable };
}
