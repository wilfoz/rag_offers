import { Component, computed, inject } from '@angular/core';
import { Api } from '../api/api.service';
import { dataHora } from '../formatos';
import { ROTULO_TIPO, resumoOrigem, type Origem } from './origem';
import { OrigemService } from './origem.service';

/** Painel lateral que mostra de onde vem o valor clicado (app-shell, "Painel de origem"). */
@Component({
  selector: 'app-painel-origem',
  host: { '(document:keydown.escape)': 'painel.fechar()' },
  template: `
    @if (origem(); as o) {
      <aside class="origem" role="dialog" aria-modal="false" aria-labelledby="origem-titulo">
        <div class="topo">
          <div>
            <div class="kicker">Origem · {{ rotulo[o.tipo] }}</div>
            <div class="ttl" id="origem-titulo">{{ o.titulo }}</div>
          </div>
          <button class="btn btn-icon btn-ghost" type="button" aria-label="Fechar" (click)="painel.fechar()">
            <i class="ph-duotone ph-x"></i>
          </button>
        </div>
        <div class="val">{{ o.valor }}</div>

        @switch (o.tipo) {
          @case ('planilha') {
            <dl>
              <div><dt>Arquivo</dt><dd>{{ o.arquivo.caminho }}</dd></div>
              <div><dt>Local</dt><dd>Aba {{ o.aba }} · célula {{ o.celula }}</dd></div>
              <div><dt>Revisão</dt><dd>{{ o.revisao }}</dd></div>
            </dl>
          }
          @case ('documento') {
            <dl>
              <div><dt>Arquivo</dt><dd>{{ o.arquivo.caminho }}</dd></div>
              <div><dt>Local</dt><dd>{{ o.local }}</dd></div>
              @if (o.remessa) { <div><dt>Remessa ou revisão</dt><dd>{{ o.remessa }}</dd></div> }
            </dl>
            @if (o.trecho) {
              <div><div class="label">Trecho</div><blockquote>{{ o.trecho }}</blockquote></div>
            }
          }
          @case ('calculado') {
            <div><div class="label">Fórmula</div><div class="formula">{{ o.formula }}</div></div>
            <div>
              <div class="label">Origens</div>
              @for (t of o.termos; track t.nome) {
                <div class="termo">
                  <div class="linha"><span>{{ t.nome }}</span><strong>{{ t.valor }}</strong></div>
                  <div class="de">{{ resumo(t.origem) }}</div>
                </div>
              }
            </div>
          }
          @case ('api') {
            <dl>
              <div><dt>Fonte</dt><dd>{{ o.fonte }}</dd></div>
              <div><dt>Ponto consultado</dt><dd>{{ o.ponto }}</dd></div>
              <div><dt>Período</dt><dd>{{ o.periodo }}</dd></div>
            </dl>
          }
        }

        <div class="rodape">
          @if (arquivoId(); as id) {
            <div>Arquivo original somente leitura{{ o.extraidoEm ? ' · extraído em ' + dataHora(o.extraidoEm) : '' }}</div>
            <a class="btn btn-secondary" [href]="api.urlArquivo(id)" target="_blank" rel="noopener">
              <i class="ph-duotone ph-arrow-square-out"></i>Abrir arquivo
            </a>
          } @else if (o.extraidoEm) {
            <div>Extraído em {{ dataHora(o.extraidoEm) }}</div>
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
export class PainelOrigem {
  protected readonly painel = inject(OrigemService);
  protected readonly api = inject(Api);
  protected readonly origem = this.painel.atual;
  protected readonly rotulo = ROTULO_TIPO;
  protected readonly dataHora = dataHora;
  protected readonly resumo = resumoOrigem;
  protected readonly arquivoId = computed(() => {
    const o = this.origem();
    return o && (o.tipo === 'planilha' || o.tipo === 'documento') ? (o.arquivo.id ?? null) : null;
  });
}
