import { Injectable, signal } from '@angular/core';
import type { Origem } from './origem';

/** Estado do painel de origem: a origem aberta e o elemento que a abriu (destacado na página). */
@Injectable({ providedIn: 'root' })
export class OrigemService {
  readonly atual = signal<Origem | null>(null);
  readonly elemento = signal<HTMLElement | null>(null);

  abrir(origem: Origem, elemento: HTMLElement | null = null): void {
    this.atual.set(origem);
    this.elemento.set(elemento);
  }

  fechar(): void {
    const el = this.elemento();
    this.atual.set(null);
    this.elemento.set(null);
    el?.focus();
  }
}
