import { Component, OnDestroy, effect, inject, input, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Api, mensagemErro } from '../api/api.service';
import { OportunidadeAtual } from '../layout/oportunidade-atual';

/** Oportunidade aberta: carrega a oportunidade, identifica-a no cabeçalho e mostra a página escolhida. */
@Component({
  selector: 'app-oportunidade',
  imports: [RouterOutlet],
  template: `
    @if (erro(); as e) {
      <main class="pagina"><p class="erro" role="alert">{{ e }}</p></main>
    } @else if (atual.valor()?.id === id()) {
      <router-outlet />
    }
  `,
})
export class OportunidadePage implements OnDestroy {
  /** Parâmetro :id da rota. */
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  protected readonly atual = inject(OportunidadeAtual);
  protected readonly erro = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.id();
      this.erro.set(null);
      this.api.oportunidade(id).then(
        (o) => this.atual.valor.set(o),
        (e) => this.erro.set(mensagemErro(e)),
      );
    });
  }

  ngOnDestroy(): void {
    this.atual.valor.set(null);
  }
}
