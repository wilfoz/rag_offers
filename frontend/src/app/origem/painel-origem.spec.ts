import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Origem } from './origem';
import { OrigemDirective } from './origem.directive';
import { OrigemService } from './origem.service';
import { PainelOrigem } from './painel-origem';

@Component({
  imports: [PainelOrigem, OrigemDirective],
  template: `<button class="src" id="valor" [appOrigem]="origem()">R$ 1,0 mi</button><app-painel-origem />`,
})
class Pagina {
  readonly origem = signal<Origem>({ tipo: 'api', titulo: 't', valor: 'v', fonte: 'f', ponto: 'p', periodo: 'x' });
}

const ARQ = { id: '42', caminho: '2 - Estudo de Custo/Calculo LT_R1.xlsm' };

async function abrir(origem: Origem) {
  const f = TestBed.createComponent(Pagina);
  f.componentInstance.origem.set(origem);
  await f.whenStable();
  (f.nativeElement.querySelector('#valor') as HTMLButtonElement).click();
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement };
}

describe('PainelOrigem', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Pagina] }));

  it('valor da planilha de custo: arquivo, aba, célula e revisão; destaca o valor clicado', async () => {
    const { el } = await abrir({ tipo: 'planilha', titulo: 'Venda do contrato', valor: 'R$ 142,6 mi', arquivo: ARQ, aba: 'BDI', celula: 'F46', revisao: 'R1 · vigente, com REIDI' });
    const painel = el.querySelector('aside')!;
    expect(painel.textContent).toContain('Origem · Planilha de custo');
    expect(painel.textContent).toContain('2 - Estudo de Custo/Calculo LT_R1.xlsm');
    expect(painel.textContent).toContain('Aba BDI · célula F46');
    expect(painel.textContent).toContain('R1 · vigente, com REIDI');
    expect(el.querySelector('#valor')!.classList).toContain('sel');
  });

  it('indicador calculado: fórmula e cada termo com valor e origem', async () => {
    const { el } = await abrir({
      tipo: 'calculado', titulo: 'Margem bruta', valor: '17,2%', formula: '(venda − custo) ÷ venda',
      termos: [
        { nome: 'Venda', valor: 'R$ 142,6 mi', origem: { tipo: 'planilha', titulo: 'Venda', valor: 'R$ 142,6 mi', arquivo: ARQ, aba: 'BDI', celula: 'F46', revisao: 'R1' } },
        { nome: 'Custo', valor: 'R$ 118,1 mi', origem: { tipo: 'planilha', titulo: 'Custo', valor: 'R$ 118,1 mi', arquivo: ARQ, aba: 'RT', celula: 'J40', revisao: 'R1' } },
      ],
    });
    const texto = el.querySelector('aside')!.textContent!;
    expect(texto).toContain('(venda − custo) ÷ venda');
    expect(texto).toContain('R$ 118,1 mi');
    expect(texto).toContain('Calculo LT_R1.xlsm · RT!J40');
    // Indicador calculado não tem arquivo próprio.
    expect(el.querySelector('aside a.btn')).toBeNull();
  });

  it('valor de documento: arquivo, seção, remessa e trecho citado', async () => {
    const { el } = await abrir({
      tipo: 'documento', titulo: 'Prazo', valor: '18 meses', arquivo: { id: '7', caminho: 'Minuta.pdf' },
      local: 'Cláusula 5.1', remessa: 'Remessa 02', trecho: '…o prazo de execução das obras é de 18 meses…',
    });
    const texto = el.querySelector('aside')!.textContent!;
    expect(texto).toContain('Cláusula 5.1');
    expect(texto).toContain('Remessa 02');
    expect(el.querySelector('aside blockquote')!.textContent).toContain('18 meses');
  });

  it('API externa: fonte, ponto consultado e período', async () => {
    const { el } = await abrir({ tipo: 'api', titulo: 'Chuva', valor: '180 mm', fonte: 'Open-Meteo', ponto: 'Ponto a 12,4 km do eixo', periodo: '2021–2025' });
    const texto = el.querySelector('aside')!.textContent!;
    expect(texto).toContain('Origem · API externa');
    expect(texto).toContain('Ponto a 12,4 km do eixo');
    expect(texto).toContain('2021–2025');
  });

  it('Abrir arquivo aponta para o original servido só para leitura', async () => {
    const { el } = await abrir({ tipo: 'planilha', titulo: 't', valor: 'v', arquivo: ARQ, aba: 'BDI', celula: 'A1', revisao: 'R1' });
    const link = el.querySelector('aside a.btn') as HTMLAnchorElement;
    expect(link.textContent).toContain('Abrir arquivo');
    expect(link.getAttribute('href')).toBe('/api/arquivos/42/conteudo');
    expect(link.target).toBe('_blank');
    expect(el.querySelector('aside')!.textContent).toContain('Arquivo original somente leitura');
  });

  it('fecha com Esc e pelo botão, tirando o destaque', async () => {
    const { f, el } = await abrir({ tipo: 'api', titulo: 't', valor: 'v', fonte: 'f', ponto: 'p', periodo: 'x' });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await f.whenStable();
    expect(el.querySelector('aside')).toBeNull();
    expect(el.querySelector('#valor')!.classList).not.toContain('sel');
    TestBed.inject(OrigemService).abrir({ tipo: 'api', titulo: 't', valor: 'v', fonte: 'f', ponto: 'p', periodo: 'x' });
    await f.whenStable();
    (el.querySelector('aside button[aria-label="Fechar"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(el.querySelector('aside')).toBeNull();
  });
});
