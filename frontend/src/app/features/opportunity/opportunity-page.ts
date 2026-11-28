import { Component, OnDestroy, effect, inject, input, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api/api.service';
import { CurrentOpportunity } from '../../core/layout/current-opportunity';

/** Oportunidade aberta: carrega a oportunidade, identifica-a no cabeçalho e mostra a página escolhida. */
@Component({
  selector: 'app-opportunity-page',
  imports: [RouterOutlet],
  template: `
    @if (error(); as e) {
      <main class="pagina"><p class="erro" role="alert">{{ e }}</p></main>
    } @else if (current.value()?.id === id()) {
      <router-outlet />
    }
  `,
})
export class OpportunityPage implements OnDestroy {
  /** Parâmetro :id da rota. */
  readonly id = input.required<string>();
  private readonly api = inject(ApiService);
  protected readonly current = inject(CurrentOpportunity);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.id();
      this.error.set(null);
      this.api.opportunity(id).then(
        (o) => this.current.value.set(o),
        (e) => this.error.set(errorMessage(e)),
      );
    });
  }

  ngOnDestroy(): void {
    this.current.value.set(null);
  }
}
