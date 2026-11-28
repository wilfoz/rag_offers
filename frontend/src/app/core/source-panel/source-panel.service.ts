import { Injectable, signal } from '@angular/core';
import type { Source } from './source';

/** Estado do painel de origem: a origem aberta e o elemento que a abriu (destacado na página). */
@Injectable({ providedIn: 'root' })
export class SourcePanelService {
  readonly current = signal<Source | null>(null);
  readonly element = signal<HTMLElement | null>(null);

  open(source: Source, element: HTMLElement | null = null): void {
    this.current.set(source);
    this.element.set(element);
  }

  close(): void {
    const el = this.element();
    this.current.set(null);
    this.element.set(null);
    el?.focus();
  }
}
