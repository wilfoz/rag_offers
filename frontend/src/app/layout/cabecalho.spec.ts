import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { Oportunidade } from '../api/tipos';
import { Cabecalho } from './cabecalho';
import { OportunidadeAtual } from './oportunidade-atual';
import { CHAVE_ULTIMA_PAGINA, PAGINAS, PAGINAS_PADRAO } from './paginas';

@Component({ template: '<p>página</p>' })
class Vazia {}

const OP = { id: '5', codigo: '2026-050', tipo: 'LT', cliente: 'ENGIE', empreendimento: 'Asa Branca', categoria: 'proposta', pasta: 'x' } as Oportunidade;

function configurar(paginas = PAGINAS_PADRAO) {
  TestBed.configureTestingModule({
    imports: [Cabecalho],
    providers: [
      provideRouter([{ path: 'oportunidades/:id/:pagina', component: Vazia }, { path: '**', component: Vazia }]),
      { provide: PAGINAS, useValue: paginas },
    ],
  });
}

describe('Cabecalho', () => {
  it('sem oportunidade aberta, não mostra as quatro páginas', async () => {
    configurar();
    const f = TestBed.createComponent(Cabecalho);
    await f.whenStable();
    expect(f.nativeElement.querySelectorAll('[data-pagina]').length).toBe(0);
  });

  it('com oportunidade aberta, identifica-a e mostra as páginas ainda não disponíveis desabilitadas', async () => {
    configurar();
    TestBed.inject(OportunidadeAtual).valor.set(OP);
    const f = TestBed.createComponent(Cabecalho);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid=identificacao]')!.textContent).toBe('2026-050 · LT · ENGIE · Asa Branca');
    const itens = [...el.querySelectorAll<HTMLButtonElement>('[data-pagina]')];
    expect(itens.map((i) => i.textContent!.trim())).toEqual(['Projeto', 'Dashboard', 'Cotações', 'Consulta']);
    expect(itens.every((i) => i.disabled)).toBe(true);
  });

  it('troca de página: abre a página da mesma oportunidade, destaca o item e lembra a escolha', async () => {
    configurar(PAGINAS_PADRAO.map((p) => ({ ...p, disponivel: p.id === 'dashboard' })));
    TestBed.inject(OportunidadeAtual).valor.set(OP);
    localStorage.removeItem(CHAVE_ULTIMA_PAGINA);
    const f = TestBed.createComponent(Cabecalho);
    await f.whenStable();
    const link = f.nativeElement.querySelector('a[data-pagina=dashboard]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/oportunidades/5/dashboard');
    link.click();
    await f.whenStable();
    expect(TestBed.inject(Router).url).toBe('/oportunidades/5/dashboard');
    expect(link.classList).toContain('atual');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(localStorage.getItem(CHAVE_ULTIMA_PAGINA)).toBe('dashboard');
    expect((f.nativeElement.querySelector('[data-pagina=projeto]') as HTMLButtonElement).disabled).toBe(true);
  });
});
