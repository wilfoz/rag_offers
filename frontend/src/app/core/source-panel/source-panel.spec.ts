import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Source } from './source';
import { SourceDirective } from './source.directive';
import { SourcePanel } from './source-panel';
import { SourcePanelService } from './source-panel.service';

@Component({
  imports: [SourcePanel, SourceDirective],
  template: `<button class="src" id="value" [appSource]="source()">R$ 1,0 mi</button><app-source-panel />`,
})
class Host {
  readonly source = signal<Source>({ kind: 'api', title: 't', value: 'v', provider: 'f', point: 'p', period: 'x' });
}

const FILE = { id: '42', path: '2 - Estudo de Custo/Calculo LT_R1.xlsm' };

async function open(source: Source) {
  const f = TestBed.createComponent(Host);
  f.componentInstance.source.set(source);
  await f.whenStable();
  (f.nativeElement.querySelector('#value') as HTMLButtonElement).click();
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement };
}

describe('SourcePanel', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Host] }));

  it('valor da planilha de custo: arquivo, aba, célula e revisão; destaca o valor clicado', async () => {
    const { el } = await open({ kind: 'workbook', title: 'Venda do contrato', value: 'R$ 142,6 mi', file: FILE, sheet: 'BDI', cell: 'F46', revision: 'R1 · vigente, com REIDI' });
    const panel = el.querySelector('aside')!;
    expect(panel.textContent).toContain('Origem · Planilha de custo');
    expect(panel.textContent).toContain('2 - Estudo de Custo/Calculo LT_R1.xlsm');
    expect(panel.textContent).toContain('Aba BDI · célula F46');
    expect(panel.textContent).toContain('R1 · vigente, com REIDI');
    expect(el.querySelector('#value')!.classList).toContain('sel');
  });

  it('indicador calculado: fórmula e cada termo com valor e origem', async () => {
    const { el } = await open({
      kind: 'calculated', title: 'Margem bruta', value: '17,2%', formula: '(venda − custo) ÷ venda',
      terms: [
        { name: 'Venda', value: 'R$ 142,6 mi', source: { kind: 'workbook', title: 'Venda', value: 'R$ 142,6 mi', file: FILE, sheet: 'BDI', cell: 'F46', revision: 'R1' } },
        { name: 'Custo', value: 'R$ 118,1 mi', source: { kind: 'workbook', title: 'Custo', value: 'R$ 118,1 mi', file: FILE, sheet: 'RT', cell: 'J40', revision: 'R1' } },
      ],
    });
    const text = el.querySelector('aside')!.textContent!;
    expect(text).toContain('(venda − custo) ÷ venda');
    expect(text).toContain('R$ 118,1 mi');
    expect(text).toContain('Calculo LT_R1.xlsm · RT!J40');
    // Indicador calculado não tem arquivo próprio.
    expect(el.querySelector('aside a.btn')).toBeNull();
  });

  it('valor de documento: arquivo, seção, remessa e trecho citado', async () => {
    const { el } = await open({
      kind: 'document', title: 'Prazo', value: '18 meses', file: { id: '7', path: 'Minuta.pdf' },
      location: 'Cláusula 5.1', delivery: 'Remessa 02', excerpt: '…o prazo de execução das obras é de 18 meses…',
    });
    const text = el.querySelector('aside')!.textContent!;
    expect(text).toContain('Cláusula 5.1');
    expect(text).toContain('Remessa 02');
    expect(el.querySelector('aside blockquote')!.textContent).toContain('18 meses');
  });

  it('API externa: fonte, ponto consultado e período', async () => {
    const { el } = await open({ kind: 'api', title: 'Chuva', value: '180 mm', provider: 'Open-Meteo', point: 'Ponto a 12,4 km do eixo', period: '2021–2025' });
    const text = el.querySelector('aside')!.textContent!;
    expect(text).toContain('Origem · API externa');
    expect(text).toContain('Ponto a 12,4 km do eixo');
    expect(text).toContain('2021–2025');
  });

  it('Abrir arquivo aponta para o original servido só para leitura', async () => {
    const { el } = await open({ kind: 'workbook', title: 't', value: 'v', file: FILE, sheet: 'BDI', cell: 'A1', revision: 'R1' });
    const link = el.querySelector('aside a.btn') as HTMLAnchorElement;
    expect(link.textContent).toContain('Abrir arquivo');
    expect(link.getAttribute('href')).toBe('/api/files/42/content');
    expect(link.target).toBe('_blank');
    expect(el.querySelector('aside')!.textContent).toContain('Arquivo original somente leitura');
  });

  it('fecha com Esc e pelo botão, tirando o destaque', async () => {
    const { f, el } = await open({ kind: 'api', title: 't', value: 'v', provider: 'f', point: 'p', period: 'x' });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await f.whenStable();
    expect(el.querySelector('aside')).toBeNull();
    expect(el.querySelector('#value')!.classList).not.toContain('sel');
    TestBed.inject(SourcePanelService).open({ kind: 'api', title: 't', value: 'v', provider: 'f', point: 'p', period: 'x' });
    await f.whenStable();
    (el.querySelector('aside button[aria-label="Fechar"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(el.querySelector('aside')).toBeNull();
  });
});
