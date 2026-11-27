import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Oportunidade, PastaRaiz } from '../api/tipos';
import { OportunidadesPage } from './oportunidades';

const base = { pasta_raiz_id: '1', pasta_raiz: '/dados/propostas/BRA-2026', analisados: 0, alterados_pendentes: 0, fora_da_analise: 0,
  apenas_nuvem: 0, ultima_analise: null, em_execucao: 0, vigentes: [], situacao_analise: 'nao_analisada' as const };
const OPS: Oportunidade[] = [
  { ...base, id: '1', pasta: '004-2026', categoria: 'estudo_leilao', codigo: '004-2026', tipo: null, cliente: null, empreendimento: null,
    arquivos: 237, a_analisar: 230, versoes_custo: 9 },
  { ...base, id: '2', pasta: '2026-050 - LT - ENGIE - Asa Branca', categoria: 'proposta', codigo: '2026-050', tipo: 'LT', cliente: 'ENGIE',
    empreendimento: 'Asa Branca', arquivos: 1368, a_analisar: 1300, versoes_custo: 20,
    vigentes: [{ escopo: '', papel: 'vigente', reidi: 'com_reidi', arquivoId: '9', nome: 'Calculo LT_R2.xlsm', revisao: 'R2' }] },
];
const PASTA: PastaRaiz = {
  id: '1', caminho: '/dados/propostas/BRA-2026', nome: 'BRA-2026', somente_leitura: true, registrada_em: '2026-11-27T12:00:00Z', oportunidades: 2,
  ultima_tarefa: { id: '1', situacao: 'concluida', tentativas: 1, erro: null, criada_em: '2026-11-27T12:00:00Z', iniciada_em: '2026-11-27T12:00:01Z' },
  ultimo_inventario: { id: '1', situacao: 'concluido', iniciado_em: '2026-11-27T12:00:01Z', concluido_em: '2026-11-27T12:01:00Z', oportunidades: 2,
    arquivos: 1605, novos: 1605, alterados: 0, inalterados: 0, removidos: 0, fora_da_analise: 12, apenas_nuvem: 0, encaminhados: 1593, erros: [], erro: null },
};

describe('OportunidadesPage', () => {
  let http: HttpTestingController;

  async function criar() {
    TestBed.configureTestingModule({
      imports: [OportunidadesPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(OportunidadesPage);
    f.detectChanges();
    http.expectOne('/api/pastas').flush([PASTA]);
    http.expectOne('/api/oportunidades').flush(OPS);
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    return f;
  }

  it('mostra a pasta registrada, o último inventário e a lista', async () => {
    const f = await criar();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('/dados/propostas/BRA-2026');
    expect(el.textContent).toContain('1.605 novos');
    expect(el.textContent).toContain('12 arquivos DWG');
    const linhas = [...el.querySelectorAll('tbody tr')].map((t) => t.textContent!.replace(/\s+/g, ' ').trim());
    expect(linhas[0]).toContain('004-2026 · Estudo de leilão');
    expect(linhas[0]).toContain('cliente e empreendimento pendentes');
    expect(linhas[0]).toContain('Indicar · 9 versões');
    expect(linhas[1]).toContain('2026-050 · ENGIE');
    expect(linhas[1]).toContain('R2 · com REIDI');
    expect(el.querySelector('tbody tr:nth-child(2) a[href="/oportunidades/2"]')!.textContent).toContain('Abrir');
  });

  it('busca e filtro', async () => {
    const f = await criar();
    f.componentInstance['busca'].set('engie');
    await f.whenStable();
    const linhas = f.nativeElement.querySelectorAll('tbody tr');
    expect(linhas.length).toBe(1);
    expect(linhas[0].textContent).toContain('2026-050 · ENGIE');
    f.componentInstance['busca'].set('');
    f.componentInstance['filtro'].set('analisada');
    await f.whenStable();
    expect(f.nativeElement.querySelector('tbody').textContent).toContain('Nenhuma oportunidade com esses filtros.');
  });

  it('registro recusado mostra o motivo', async () => {
    const f = await criar();
    f.componentInstance.abrirDialogo();
    f.componentInstance['caminho'].set('/nao/existe');
    const p = f.componentInstance.registrar();
    http.expectOne('/api/pastas').flush({ message: 'A pasta "/nao/existe" não existe.' }, { status: 400, statusText: 'Bad Request' });
    await p;
    await f.whenStable();
    expect(f.componentInstance['dialogo']()).toBe(true);
    expect(f.nativeElement.querySelector('.dialog [role=alert]').textContent).toContain('não existe');
  });
});
