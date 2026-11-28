import { Directive, ElementRef, computed, inject, input } from '@angular/core';
import type { Source } from './source';
import { SourcePanelService } from './source-panel.service';

/**
 * Torna um valor clicável: abre o painel de origem e destaca o valor enquanto o painel
 * estiver aberto. Uso: `<button class="src" [appSource]="source">valor</button>`.
 */
@Directive({
  selector: '[appSource]',
  host: {
    '(click)': 'open()',
    '[class.sel]': 'selected()',
    '[attr.aria-haspopup]': '"dialog"',
    '[attr.type]': '"button"',
  },
})
export class SourceDirective {
  readonly appSource = input.required<Source>();
  private readonly panel = inject(SourcePanelService);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly selected = computed(() => this.panel.element() === this.el.nativeElement);

  open(): void {
    this.panel.open(this.appSource(), this.el.nativeElement);
  }
}
