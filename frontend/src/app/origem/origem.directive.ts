import { Directive, ElementRef, computed, inject, input } from '@angular/core';
import type { Origem } from './origem';
import { OrigemService } from './origem.service';

/**
 * Torna um valor clicável: abre o painel de origem e destaca o valor enquanto o painel
 * estiver aberto. Uso: `<button class="src" [appOrigem]="origem">valor</button>`.
 */
@Directive({
  selector: '[appOrigem]',
  host: {
    '(click)': 'abrir()',
    '[class.sel]': 'selecionado()',
    '[attr.aria-haspopup]': '"dialog"',
    '[attr.type]': '"button"',
  },
})
export class OrigemDirective {
  readonly appOrigem = input.required<Origem>();
  private readonly painel = inject(OrigemService);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly selecionado = computed(() => this.painel.elemento() === this.el.nativeElement);

  abrir(): void {
    this.painel.abrir(this.appOrigem(), this.el.nativeElement);
  }
}
