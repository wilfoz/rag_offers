import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Cabecalho } from './layout/cabecalho';
import { PainelOrigem } from './origem/painel-origem';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Cabecalho, PainelOrigem],
  template: `
    <app-cabecalho />
    <router-outlet />
    <app-painel-origem />
  `,
})
export class App {}
