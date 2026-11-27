import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { identificacaoCompleta } from '../formatos';
import { OportunidadeAtual } from './oportunidade-atual';
import { CHAVE_ULTIMA_PAGINA, PAGINAS, type Pagina } from './paginas';

/** Cabeçalho comum: nome do sistema, oportunidade aberta e navegação entre as quatro páginas. */
@Component({
  selector: 'app-cabecalho',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="topo">
      <div class="marca">
        <a routerLink="/" class="nome">RAG-Ofertas</a>
        <span class="sub" data-testid="identificacao">{{ identificacao() }}</span>
      </div>
      <nav class="abas" aria-label="Páginas da oportunidade">
        @if (oportunidade(); as o) {
          @for (p of paginas; track p.id) {
            @if (p.disponivel) {
              <a [routerLink]="['/oportunidades', o.id, p.id]" routerLinkActive="atual" ariaCurrentWhenActive="page"
                 (click)="lembrar(p)" [attr.data-pagina]="p.id">
                <i class="ph-duotone {{ p.icone }}"></i>{{ p.rotulo }}
              </a>
            } @else {
              <button type="button" disabled [attr.data-pagina]="p.id" title="Ainda não disponível nesta versão">
                <i class="ph-duotone {{ p.icone }}"></i>{{ p.rotulo }}
              </button>
            }
          }
        }
        <a class="lista" routerLink="/" routerLinkActive="atual" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">
          <i class="ph-duotone ph-list-magnifying-glass"></i>Oportunidades
        </a>
      </nav>
    </header>
  `,
  styles: `
    .topo { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-6); padding: var(--space-4) var(--space-8) var(--space-2);
      max-width: var(--largura-max); margin: 0 auto; }
    .marca { display: flex; flex-direction: column; margin-right: auto; min-width: 0; }
    .nome { font-family: var(--font-heading); font-weight: var(--font-heading-weight); font-size: var(--text-brand); letter-spacing: -0.01em;
      color: var(--color-text); text-decoration: none; }
    .sub { font-size: var(--text-sm); color: var(--color-neutral-700); }
    .abas { display: flex; gap: var(--space-6); flex-wrap: wrap; align-items: center; }
    .abas a, .abas button { display: flex; align-items: center; gap: var(--space-1); background: none; border: 0; padding: var(--space-1) 0;
      font-size: var(--text-body); color: var(--color-text); text-decoration: none; cursor: pointer;
      border-bottom: var(--borda-destaque) solid transparent; }
    .abas i { font-size: var(--icon-md); }
    .abas a:hover { color: var(--color-accent-700); }
    .abas a.atual { color: var(--color-accent-700); border-bottom-color: var(--color-accent); }
    .abas button:disabled { opacity: 0.45; cursor: not-allowed; }
    .abas .lista { font-size: var(--text-md); color: var(--color-neutral-700); }
    @media (max-width: 640px) { .topo { padding-left: var(--space-4); padding-right: var(--space-4); } }
  `,
})
export class Cabecalho {
  protected readonly paginas = inject(PAGINAS);
  protected readonly oportunidade = inject(OportunidadeAtual).valor;
  protected readonly identificacao = computed(() => {
    const o = this.oportunidade();
    return o ? identificacaoCompleta(o) : 'Ofertas de linhas de transmissão';
  });

  lembrar(p: Pagina): void {
    try { localStorage.setItem(CHAVE_ULTIMA_PAGINA, p.id); } catch { /* armazenamento indisponível */ }
  }
}
