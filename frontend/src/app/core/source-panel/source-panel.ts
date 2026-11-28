import { Component, computed, inject } from '@angular/core';
import { formatDateTime } from '../../shared/formatting/formatting';
import { ApiService } from '../api/api.service';
import { SOURCE_KIND_LABEL, sourceSummary } from './source';
import { SourcePanelService } from './source-panel.service';

/** Painel lateral que mostra de onde vem o valor clicado (app-shell, "Painel de origem"). */
@Component({
  selector: 'app-source-panel',
  host: { '(document:keydown.escape)': 'panel.close()' },
  template: `
    @if (source(); as s) {
      <aside class="origem" role="dialog" aria-modal="false" aria-labelledby="source-title">
        <div class="topo">
          <div>
            <div class="kicker">Origem · {{ kindLabel[s.kind] }}</div>
            <div class="ttl" id="source-title">{{ s.title }}</div>
          </div>
          <button class="btn btn-icon btn-ghost" type="button" aria-label="Fechar" (click)="panel.close()">
            <i class="ph-duotone ph-x"></i>
          </button>
        </div>
        <div class="val">{{ s.value }}</div>

        @switch (s.kind) {
          @case ('workbook') {
            <dl>
              <div><dt>Arquivo</dt><dd>{{ s.file.path }}</dd></div>
              <div><dt>Local</dt><dd>Aba {{ s.sheet }} · célula {{ s.cell }}</dd></div>
              <div><dt>Revisão</dt><dd>{{ s.revision }}</dd></div>
            </dl>
          }
          @case ('document') {
            <dl>
              <div><dt>Arquivo</dt><dd>{{ s.file.path }}</dd></div>
              <div><dt>Local</dt><dd>{{ s.location }}</dd></div>
              @if (s.delivery) { <div><dt>Remessa ou revisão</dt><dd>{{ s.delivery }}</dd></div> }
            </dl>
            @if (s.excerpt) {
              <div><div class="label">Trecho</div><blockquote>{{ s.excerpt }}</blockquote></div>
            }
          }
          @case ('calculated') {
            <div><div class="label">Fórmula</div><div class="formula">{{ s.formula }}</div></div>
            <div>
              <div class="label">Origens</div>
              @for (t of s.terms; track t.name) {
                <div class="termo">
                  <div class="linha"><span>{{ t.name }}</span><strong>{{ t.value }}</strong></div>
                  <div class="de">{{ summary(t.source) }}</div>
                </div>
              }
            </div>
          }
          @case ('api') {
            <dl>
              <div><dt>Fonte</dt><dd>{{ s.provider }}</dd></div>
              <div><dt>Ponto consultado</dt><dd>{{ s.point }}</dd></div>
              <div><dt>Período</dt><dd>{{ s.period }}</dd></div>
            </dl>
          }
        }

        <div class="rodape">
          @if (fileId(); as id) {
            <div>Arquivo original somente leitura{{ s.extractedAt ? ' · extraído em ' + formatDateTime(s.extractedAt) : '' }}</div>
            <a class="btn btn-secondary" [href]="api.fileContentUrl(id)" target="_blank" rel="noopener">
              <i class="ph-duotone ph-arrow-square-out"></i>Abrir arquivo
            </a>
          } @else if (s.extractedAt) {
            <div>Extraído em {{ formatDateTime(s.extractedAt) }}</div>
          }
        </div>
      </aside>
    }
  `,
  styles: `
    .origem { position: fixed; top: 0; right: 0; bottom: 0; width: min(var(--largura-painel), 100vw); background: var(--color-surface);
      box-shadow: var(--shadow-lg); padding: var(--space-6); overflow-y: auto; z-index: 20; display: flex; flex-direction: column; gap: var(--space-4); }
    .topo { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-2); }
    .topo .kicker { font-size: var(--text-2xs); }
    .topo i { font-size: var(--icon-lg); }
    .ttl { font-family: var(--font-heading); font-weight: var(--font-heading-weight); font-size: var(--text-2xl); line-height: 1.2; }
    .val { font-family: var(--font-heading); font-weight: var(--font-heading-weight); font-size: var(--text-value); line-height: 1.1; overflow-wrap: anywhere; }
    dl { margin: 0; display: grid; gap: var(--space-3); }
    dt { font-size: var(--text-xs); letter-spacing: var(--tracking-label); text-transform: uppercase; color: var(--color-neutral-700); }
    dd { margin: 0; font-size: var(--text-base); overflow-wrap: anywhere; }
    blockquote { margin: 0; padding: var(--space-3); background: var(--color-bg); border-radius: var(--radius-md); font-style: italic; font-size: var(--text-base); line-height: 1.6; }
    .formula { font-style: italic; font-size: var(--text-body); }
    .termo { padding: var(--space-2) 0; border-bottom: var(--borda-fina) solid var(--color-divider); display: flex; flex-direction: column; gap: var(--space-1); }
    .termo .linha { display: flex; justify-content: space-between; gap: var(--space-2); }
    .termo .de { font-size: var(--text-sm); color: var(--color-neutral-700); overflow-wrap: anywhere; }
    .rodape { margin-top: auto; font-size: var(--text-sm); color: var(--color-neutral-700); display: flex; flex-direction: column; gap: var(--space-2); }
  `,
})
export class SourcePanel {
  protected readonly panel = inject(SourcePanelService);
  protected readonly api = inject(ApiService);
  protected readonly source = this.panel.current;
  protected readonly kindLabel = SOURCE_KIND_LABEL;
  protected readonly formatDateTime = formatDateTime;
  protected readonly summary = sourceSummary;
  protected readonly fileId = computed(() => {
    const s = this.source();
    return s && (s.kind === 'workbook' || s.kind === 'document') ? (s.file.id ?? null) : null;
  });
}
