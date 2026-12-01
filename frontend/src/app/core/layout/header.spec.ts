import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { Opportunity } from '../api/api.types';
import { CurrentOpportunity } from './current-opportunity';
import { Header } from './header';
import { DEFAULT_PAGES, LAST_PAGE_KEY, PAGES } from './pages';

@Component({ template: '<p>página</p>' })
class Empty {}

const OPPORTUNITY = { id: '5', code: '2026-050', projectType: 'LT', client: 'ENGIE', project: 'Asa Branca', category: 'proposal', folder: 'x' } as Opportunity;

function configure(pages = DEFAULT_PAGES) {
  TestBed.configureTestingModule({
    imports: [Header],
    providers: [
      provideRouter([{ path: 'opportunities/:id/:page', component: Empty }, { path: '**', component: Empty }]),
      { provide: PAGES, useValue: pages },
    ],
  });
}

describe('Header', () => {
  it('sem oportunidade aberta, não mostra as quatro páginas', async () => {
    configure();
    const f = TestBed.createComponent(Header);
    await f.whenStable();
    expect(f.nativeElement.querySelectorAll('[data-page]').length).toBe(0);
  });

  it('com oportunidade aberta, identifica-a, mostra as páginas ainda não disponíveis desabilitadas e Projeto, Dashboard e Consulta disponíveis', async () => {
    configure();
    TestBed.inject(CurrentOpportunity).value.set(OPPORTUNITY);
    const f = TestBed.createComponent(Header);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid=identification]')!.textContent).toBe('2026-050 · LT · ENGIE · Asa Branca');
    const items = [...el.querySelectorAll<HTMLElement>('[data-page]')];
    expect(items.map((i) => i.textContent!.trim())).toEqual(['Projeto', 'Dashboard', 'Cotações', 'Consulta']);
    expect((items[2] as HTMLButtonElement).disabled).toBe(true);
    // Projeto, Dashboard e Consulta já chegaram: links para a página da oportunidade.
    expect(items[0].getAttribute('href')).toBe('/opportunities/5/project');
    expect(items[1].getAttribute('href')).toBe('/opportunities/5/dashboard');
    expect(items[3].tagName).toBe('A');
    expect(items[3].getAttribute('href')).toBe('/opportunities/5/query');
  });

  it('troca de página: abre a página da mesma oportunidade, destaca o item e lembra a escolha', async () => {
    configure(DEFAULT_PAGES.map((p) => ({ ...p, available: p.id === 'dashboard' })));
    TestBed.inject(CurrentOpportunity).value.set(OPPORTUNITY);
    localStorage.removeItem(LAST_PAGE_KEY);
    const f = TestBed.createComponent(Header);
    await f.whenStable();
    const link = f.nativeElement.querySelector('a[data-page=dashboard]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/opportunities/5/dashboard');
    link.click();
    await f.whenStable();
    expect(TestBed.inject(Router).url).toBe('/opportunities/5/dashboard');
    expect(link.classList).toContain('atual');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(localStorage.getItem(LAST_PAGE_KEY)).toBe('dashboard');
    expect((f.nativeElement.querySelector('[data-page=project]') as HTMLButtonElement).disabled).toBe(true);
  });
});
