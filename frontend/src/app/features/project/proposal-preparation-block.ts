import { Component, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatNumber } from '../../shared/formatting/formatting';
import { ProposalPreparationStore } from './proposal-preparation.store';

/**
 * Bloco "Preparação da proposta" no topo da página do projeto (add-proposal-documents): 1. planilha da proposta
 * (vigente ou planilha-modelo) e 2. documentos anexados, com "Anexar documentos".
 */
@Component({
  selector: 'app-proposal-preparation-block',
  imports: [FormsModule, RouterLink],
  styleUrl: './proposal-documents.css',
  template: `
    @let st = store.step();
    @let sw = store.scopeWorkbook();
    @let sum = store.docs()?.summary;
    <section class="prep" aria-label="Preparação da proposta">
      <div class="prep-step">
        <div class="prep-num">1</div>
        <div class="prep-body">
          <div class="label">Planilha da proposta</div>
          <p class="prep-text">{{ st.text }}@if (st.warning) { · <span class="erro">{{ st.warning }}</span> }</p>
          <div class="prep-actions">
            @if (st.kind === 'current' || st.kind === 'versions') {
              <a class="btn btn-secondary" [routerLink]="['/opportunities', opportunityId(), 'cost-workbook']"><i class="ph-duotone ph-file-xls"></i>@if (st.kind === 'current') { Planilha vigente } @else { Indicar vigente }</a>
            }
            @if ((st.kind === 'choose' || st.kind === 'template') && store.workbook()?.templates?.length) {
              <select class="select input-sm" aria-label="Planilha-modelo" [ngModel]="store.templateChoice()" (ngModelChange)="store.templateChoice.set($event)" [disabled]="store.busy()">
                @for (t of store.workbook()!.templates; track t.name) { <option [value]="t.name">{{ t.name }}</option> }
              </select>
              <button class="btn btn-secondary" type="button" (click)="store.chooseTemplate()"
                [disabled]="store.busy() || !store.templateChoice() || store.templateChoice() === sw?.template?.fileName">
                <i class="ph-duotone ph-file-plus"></i>{{ st.kind === 'template' ? 'Trocar modelo' : 'Usar modelo' }}</button>
            }
            @if (st.kind === 'template') {
              <button class="btn btn-ghost" type="button" (click)="store.removeTemplate()" [disabled]="store.busy()">Retirar modelo</button>
            }
          </div>
          @if (st.kind === 'none' && sw && !sw.current && !sw.versions) {
            <p class="note">Coloque a planilha-modelo em branco (XLSX ou XLSM) em {{ store.workbook()?.folder }} para poder escolhê-la.</p>
          }
          @if (st.kind === 'template') {
            <p class="note">O modelo só fica registrado: não é lido nem alimenta o dashboard. Quando a planilha de custo entrar na pasta, indique a vigente.</p>
          }
        </div>
      </div>
      <div class="prep-step">
        <div class="prep-num">2</div>
        <div class="prep-body">
          <div class="label">Documentos da proposta</div>
          <p class="prep-text">
            @if (sum && sum.attached) {
              {{ n(sum.attached) }} {{ sum.attached === 1 ? 'anexado' : 'anexados' }} · {{ n(sum.analyzed) }} {{ sum.analyzed === 1 ? 'analisado' : 'analisados' }}
              @if (sum.queued) { · {{ n(sum.queued) }} na fila }
              @if (sum.failed) { · <span class="erro">{{ n(sum.failed) }} com falha</span> }
            } @else {
              Nenhum documento anexado. Só os documentos anexados são analisados.
            }
          </p>
          <div class="prep-actions">
            <button class="btn btn-primary" type="button" (click)="store.openDialog()"><i class="ph-duotone ph-paperclip"></i>Anexar documentos</button>
          </div>
        </div>
      </div>
      @if (store.error(); as e) { <p class="erro" role="alert">{{ e }}</p> }
    </section>
  `,
})
export class ProposalPreparationBlock {
  protected readonly store = inject(ProposalPreparationStore);
  readonly opportunityId = input.required<string>();
  protected readonly n = formatNumber;
}
