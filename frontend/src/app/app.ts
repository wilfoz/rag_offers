import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from './core/layout/header';
import { SourcePanel } from './core/source-panel/source-panel';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, SourcePanel],
  template: `
    <app-header />
    <router-outlet />
    <app-source-panel />
  `,
})
export class App {}
