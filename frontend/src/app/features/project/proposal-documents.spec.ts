import { Component, inject } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AttachResponse, OpportunityFile, ProposalDocument, ProposalDocumentsView, ProposalWorkbookView } from '../../core/api/api.types';
import { attachmentLabel } from '../../shared/formatting/formatting';
import { attachSummary, folderTree, selectableUnder, workbookStep, type FolderNode } from './proposal-documents';
import { ProposalDocumentsSection } from './proposal-documents-section';
import { ProposalPreparationBlock } from './proposal-preparation-block';
import { ProposalPreparationStore } from './proposal-preparation.store';

const CLIENT = '1- Documentos do Cliente/01 - 25.03.2026';
const file = (id: string, p: string, over: Partial<OpportunityFile> = {}): OpportunityFile => ({
  id, path: p, name: p.split('/').pop()!, extension: 'pdf', size: 10, modifiedAt: '2026-05-01T12:00:00Z', section: 'Documentos do Cliente',
  deliveryDate: '2026-03-25', revision: null, state: 'unchanged', analysisStatus: 'pending', analyzedAt: null, removedAt: null,
  attached: false, attachment: { status: 'to_analyze', date: null, detail: null }, ...over,
});
const FILES: OpportunityFile[] = [
  file('1', `${CLIENT}/ET.pdf`),
  file('2', `${CLIENT}/Memorial.pdf`, { attached: true, analysisStatus: 'analyzed', attachment: { status: 'analyzed', date: '2026-11-30T15:00:00Z', detail: null } }),
  file('3', `${CLIENT}/Anexos/Perfil.dwg`, { extension: 'dwg', analysisStatus: 'out_of_scope', attachment: { status: 'out_of_scope', date: null, detail: 'DWG fora da análise' } }),
  file('4', '5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf', { section: 'Proposta Entregue' }),
  file('5', `${CLIENT}/Sumido.pdf`, { state: 'removed' }),
];
const COT = '8 - Cotações e Contratos';
const NESTED: OpportunityFile[] = [
  file('c1', `${COT}/Contratos/Capital GEO/Contrato.pdf`, { section: 'Cotações e Contratos' }),
  file('c2', `${COT}/Contratos/Aditivo.pdf`, { section: 'Cotações e Contratos' }),
  file('f1', `${COT}/Fornecimentos/Torres/Cotacao.pdf`, { section: 'Cotações e Contratos' }),
  file('p1', `${COT}/Propostas/Sondagem.pdf`, { section: 'Cotações e Contratos' }),
  file('r1', 'Leia-me.pdf', { section: null }),
];
const shape = (n: FolderNode): unknown => ({ name: n.name, count: n.count, files: n.files.map((f) => f.id), folders: n.folders.map(shape) });
const doc = (fileId: string, p: string, over: Partial<ProposalDocument> = {}): ProposalDocument => ({
  fileId, path: p, name: p.split('/').pop()!, section: 'Documentos do Cliente', revision: null, deliveryDate: '2026-03-25', attachedAt: '2026-12-03T12:00:00Z',
  origin: 'user', status: 'analyzed', date: '2026-11-30T15:00:00Z', detail: null, alsoAnalyzedIn: [], ...over,
});
const summary = (over: Partial<ProposalDocumentsView['summary']> = {}) => ({ attached: 0, analyzed: 0, queued: 0, pending: 0, failed: 0, outOfScope: 0, removed: 0, ...over });
const WORKBOOK: ProposalWorkbookView = {
  folder: 'C:\\RAG\\templates\\planilhas', templates: [{ name: 'Modelo Calculo LT.xlsm', size: 10, modifiedAt: '2026-12-01T12:00:00Z' }],
  scopes: [{ scope: '', current: null, versions: 0, template: null }],
};

describe('documentos da proposta: regras da tela', () => {
  it('árvore aninhada por pasta e subpasta, com o total de arquivos e sem os removidos', () => {
    expect(shape(folderTree(FILES))).toEqual({ name: '', count: 4, files: [], folders: [
      { name: '1- Documentos do Cliente', count: 3, files: [], folders: [
        { name: '01 - 25.03.2026', count: 3, files: ['1', '2'], folders: [{ name: 'Anexos', count: 1, files: ['3'], folders: [] }] }] },
      { name: '5 - Proposta Entregue', count: 1, files: [], folders: [{ name: '5.4 - 03.06.2026 R1', count: 1, files: ['4'], folders: [] }] },
    ] });
    expect(folderTree(FILES).folders[0].folders[0].folders[0].path).toBe(`${CLIENT}/Anexos`);
  });

  it('árvore: arquivos na raiz e pastas em ordem numérica', () => {
    const t = folderTree([...NESTED, file('x', '10 - Outros/a.pdf'), file('y', '2 - Engenharia/b.pdf')]);
    expect(t.folders.map((n) => n.name)).toEqual(['2 - Engenharia', COT, '10 - Outros']);
    expect(t.files.map((f) => f.id)).toEqual(['r1']);
    expect(t.folders[1].folders.map((n) => [n.name, n.count])).toEqual([['Contratos', 2], ['Fornecimentos', 1], ['Propostas', 1]]);
  });

  it('árvore com busca: só os ramos dos arquivos encontrados, sem acento nem caixa', () => {
    expect(shape(folderTree(FILES, 'memorial'))).toEqual({ name: '', count: 1, files: [], folders: [
      { name: '1- Documentos do Cliente', count: 1, files: [], folders: [{ name: '01 - 25.03.2026', count: 1, files: ['2'], folders: [] }] }] });
    expect(folderTree(NESTED, 'COTACOES E CONTRATOS/contratos').count).toBe(2);
    expect(folderTree(FILES, 'COTAÇÕES').count).toBe(0);
  });

  it('pasta inteira: os escolhíveis da pasta e das subpastas, sem anexados nem removidos', () => {
    expect(selectableUnder(FILES, CLIENT).map((f) => f.id)).toEqual(['1', '3']);
    expect(selectableUnder(FILES, '').map((f) => f.id)).toEqual(['1', '3', '4']);
  });

  it('pasta inteira com busca: só os escolhíveis encontrados na busca', () => {
    expect(selectableUnder(NESTED, COT, 'SONDAGEM').map((f) => f.id)).toEqual(['p1']);
    expect(selectableUnder(NESTED, COT, 'cotacao').map((f) => f.id)).toEqual(['f1']);
    expect(selectableUnder(FILES, CLIENT, 'memorial')).toEqual([]);
    expect(selectableUnder(NESTED, COT, '  ').map((f) => f.id)).toEqual(['c1', 'c2', 'f1', 'p1']);
  });

  it('rótulos da situação', () => {
    expect(attachmentLabel({ status: 'analyzed', date: '2026-11-30T15:00:00Z', detail: null }, { justAttached: true }).label).toBe('Já analisado em 30/11/2026');
    expect(attachmentLabel({ status: 'analyzed', date: '2026-11-30T15:00:00Z', detail: null }).label).toBe('Analisado em 30/11/2026');
    expect(attachmentLabel({ status: 'same_content', date: null, detail: '5 - Proposta Entregue/PT.pdf' })).toMatchObject({ label: 'Mesmo conteúdo, já analisado', detail: 'Igual a 5 - Proposta Entregue/PT.pdf' });
    expect(attachmentLabel({ status: 'changed', date: '2026-11-30T15:00:00Z', detail: null }, { queued: true }).label).toBe('Mudou desde a análise em 30/11/2026 · na fila');
    expect(attachmentLabel({ status: 'out_of_scope', date: null, detail: 'DWG fora da análise' })).toMatchObject({ label: 'Fora da análise', tag: 'tag-outline', detail: 'DWG fora da análise' });
    expect(attachmentLabel({ status: 'failed', date: null, detail: 'tempo esgotado' })).toMatchObject({ label: 'Falha na análise', detail: 'tempo esgotado' });
  });

  it('resumo do anexo por situação', () => {
    const r: AttachResponse = {
      results: [
        { ...doc('1', 'a.pdf', { status: 'analyzed' }), queued: false, alreadyAttached: false },
        { ...doc('2', 'b.pdf', { status: 'same_content', detail: 'x.pdf' }), queued: true, alreadyAttached: false },
        { ...doc('3', 'c.pdf', { status: 'queued', alsoAnalyzedIn: [{ opportunityId: '9', folder: '004-2026' }] }), queued: true, alreadyAttached: false },
        { ...doc('4', 'd.pdf', { status: 'queued' }), queued: true, alreadyAttached: false },
        { ...doc('5', 'e.dwg', { status: 'out_of_scope' }), queued: false, alreadyAttached: false },
        { ...doc('6', 'f.pdf', { status: 'analyzed' }), queued: false, alreadyAttached: true },
      ],
      refused: [{ fileId: '7', path: 'g.pdf', reason: 'removido da pasta no último inventário' }], queued: 3, unchecked: 1,
    };
    expect(attachSummary(r)).toEqual([
      '1 já analisado', '1 com o mesmo conteúdo de um documento já analisado', '2 postos na fila de análise', '1 fora da análise',
      '1 também analisado em outra oportunidade (analisado de novo nesta)', '1 já estava anexado', '1 recusado',
      '1 foi para a fila sem conferir o conteúdo (tempo esgotado): a análise detecta as cópias',
    ]);
  });

  it('passo 1: vigente, versões sem vigente, modelo e nenhum modelo fornecido', () => {
    const cur = { scope: '', role: 'current' as const, reidi: 'with_reidi' as const, fileId: '9', name: 'Calculo LT_R2.xlsm', revision: 'R2' };
    expect(workbookStep({ scope: '', current: cur, versions: 2, template: null }, 1)).toMatchObject({ kind: 'current', text: 'Vigente: Calculo LT_R2.xlsm · R2 · com REIDI' });
    expect(workbookStep({ scope: '', current: null, versions: 2, template: null }, 1)).toMatchObject({ kind: 'versions', text: '2 versões da planilha de custo na pasta · indique a vigente' });
    expect(workbookStep({ scope: '', current: null, versions: 0, template: { scope: '', fileName: 'M.xlsm', selectedAt: '2026-12-02T12:00:00Z', found: false } }, 0))
      .toMatchObject({ kind: 'template', text: 'Planilha-modelo: M.xlsm · escolhida em 02/12/2026', warning: 'modelo não encontrado na pasta de templates' });
    expect(workbookStep({ scope: '', current: null, versions: 0, template: null }, 1).kind).toBe('choose');
    expect(workbookStep({ scope: '', current: null, versions: 0, template: null }, 0).kind).toBe('none');
  });
});

@Component({
  selector: 'app-host',
  imports: [ProposalPreparationBlock, ProposalDocumentsSection],
  providers: [ProposalPreparationStore],
  template: `<app-proposal-preparation-block opportunityId="2" /><app-proposal-documents-section />`,
})
class Host { readonly store = inject(ProposalPreparationStore); }

describe('documentos da proposta: tela', () => {
  let http: HttpTestingController;

  async function create(workbook: ProposalWorkbookView, docs: ProposalDocumentsView) {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const loading = f.componentInstance.store.load('2', '');
    http.expectOne('/api/opportunities/2/proposal-workbook').flush(workbook);
    http.expectOne('/api/opportunities/2/proposal-documents').flush(docs);
    await loading;
    await f.whenStable();
    return { f, el: f.nativeElement as HTMLElement, store: f.componentInstance.store };
  }
  const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

  afterEach(() => TestBed.inject(ProposalPreparationStore, null)?.ngOnDestroy());

  it('sem planilha: escolhe a planilha-modelo; sem documentos anexados', async () => {
    const { f, el } = await create(WORKBOOK, { documents: [], summary: summary() });
    expect(text(el.querySelector('.prep')!)).toContain('Sem planilha de custo na pasta: escolha uma planilha-modelo.');
    expect(text(el.querySelector('.prep')!)).toContain('Nenhum documento anexado. Só os documentos anexados são analisados.');
    expect(text(el)).toContain('Nenhum documento anexado.');
    const use = [...el.querySelectorAll('.prep button')].find((b) => b.textContent!.includes('Usar modelo')) as HTMLButtonElement;
    use.click();
    const req = http.expectOne('/api/opportunities/2/cost-template');
    expect([req.request.method, req.request.body]).toEqual(['PUT', { scope: '', fileName: 'Modelo Calculo LT.xlsm' }]);
    req.flush({ ...WORKBOOK, scopes: [{ scope: '', current: null, versions: 0, template: { scope: '', fileName: 'Modelo Calculo LT.xlsm', selectedAt: '2026-12-03T12:00:00Z', found: true } }] });
    await f.whenStable();
    expect(text(el.querySelector('.prep')!)).toContain('Planilha-modelo: Modelo Calculo LT.xlsm · escolhida em 03/12/2026');
    expect(text(el.querySelector('.prep')!)).toContain('não é lido nem alimenta o dashboard');
  });

  it('nenhum modelo fornecido: orienta onde colocar', async () => {
    const { el } = await create({ ...WORKBOOK, templates: [] }, { documents: [], summary: summary() });
    expect(text(el.querySelector('.prep')!)).toContain('nenhuma planilha-modelo fornecida');
    expect(text(el.querySelector('.prep')!)).toContain('C:\\RAG\\templates\\planilhas');
    expect(el.querySelector('.prep select')).toBeNull();
  });

  it('lista os anexados com a situação, atualiza enquanto houver fila e retira com confirmação', async () => {
    const queued = doc('1', `${CLIENT}/ET.pdf`, { status: 'queued', date: null });
    const { f, el, store } = await create(
      { ...WORKBOOK, scopes: [{ scope: '', current: { scope: '', role: 'current', reidi: null, fileId: '9', name: 'Calculo LT_R2.xlsm', revision: 'R2' }, versions: 1, template: null }] },
      { documents: [doc('2', `${CLIENT}/Memorial.pdf`, { alsoAnalyzedIn: [{ opportunityId: '9', folder: '004-2026' }] }), queued,
        doc('3', `${CLIENT}/Perfil.dwg`, { status: 'out_of_scope', date: null, detail: 'DWG fora da análise', origin: 'migration' })],
        summary: summary({ attached: 3, analyzed: 1, queued: 1, outOfScope: 1 }) },
    );
    expect(text(el.querySelector('.prep')!)).toContain('Vigente: Calculo LT_R2.xlsm · R2 · REIDI não indicado');
    expect(text(el.querySelector('.prep')!)).toContain('3 anexados · 1 analisado · 1 na fila');
    const rows = [...el.querySelectorAll('app-proposal-documents-section tbody tr')].map(text);
    expect(rows[0]).toContain('Analisado em 30/11/2026');
    expect(rows[0]).toContain('Também analisado em 004-2026');
    expect(rows[1]).toContain('Na fila');
    expect(rows[2]).toContain('Fora da análise');
    expect(rows[2]).toContain('DWG fora da análise');
    expect(rows[2]).toContain('análise anterior');
    expect(store['timer']).not.toBeNull();

    const retirar = el.querySelector('button[aria-label="Retirar ET.pdf"]') as HTMLButtonElement;
    retirar.click();
    await f.whenStable();
    (el.querySelector('.confirm-inline .btn-primary') as HTMLButtonElement).click();
    const del = http.expectOne('/api/opportunities/2/proposal-documents/1');
    expect(del.request.method).toBe('DELETE');
    del.flush({ detached: true, cancelled: 1 });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/opportunities/2/proposal-documents').flush({ documents: [], summary: summary() });
    await f.whenStable();
    expect(store['timer']).toBeNull();
  });

  it('diálogo: escolhe a pasta inteira, anexa e mostra o resultado', async () => {
    const { f, el, store } = await create(WORKBOOK, { documents: [], summary: summary() });
    (el.querySelector('.prep .btn-primary') as HTMLButtonElement).click();
    http.expectOne('/api/opportunities/2/files').flush(FILES);
    await f.whenStable();
    const dialog = el.querySelector('.attach-dialog')!;
    expect(text(dialog)).toContain('1- Documentos do Cliente');
    expect(text(dialog)).not.toContain('01 - 25.03.2026');
    store.toggleFolder(CLIENT, true);
    await f.whenStable();
    expect([...store.selected()].sort()).toEqual(['1', '3']);
    expect(text(dialog.querySelector('.dialog-actions')!)).toContain('Anexar 2 documentos');
    store.toggleExpanded('1- Documentos do Cliente');
    store.toggleExpanded(CLIENT);
    await f.whenStable();
    const memorial = [...dialog.querySelectorAll('.pick')].find((p) => p.textContent!.includes('Memorial.pdf'))!;
    expect(text(memorial)).toContain('Anexado');
    expect((memorial.querySelector('input') as HTMLInputElement).disabled).toBe(true);

    (dialog.querySelector('.dialog-actions .btn-primary') as HTMLButtonElement).click();
    await f.whenStable();
    expect(text(dialog)).toContain('Conferindo o conteúdo dos arquivos');
    const post = http.expectOne('/api/opportunities/2/proposal-documents');
    expect(post.request.body).toEqual({ fileIds: ['1', '3'] });
    post.flush({
      results: [{ ...doc('1', `${CLIENT}/ET.pdf`, { status: 'queued', date: null }), queued: true, alreadyAttached: false },
        { ...doc('3', `${CLIENT}/Anexos/Perfil.dwg`, { status: 'out_of_scope', date: null, detail: 'DWG fora da análise' }), queued: false, alreadyAttached: false }],
      refused: [], queued: 1, unchecked: 0,
    } satisfies AttachResponse);
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/opportunities/2/files').flush(FILES.map((x) => (x.id === '1' || x.id === '3' ? { ...x, attached: true } : x)));
    http.expectOne('/api/opportunities/2/proposal-documents').flush({ documents: [], summary: summary({ attached: 3, queued: 1 }) });
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    expect(text(dialog)).toContain('1 posto na fila de análise');
    expect(text(dialog)).toContain('1 fora da análise');
    const dwg = [...dialog.querySelectorAll('.attach-results li')].find((li) => li.textContent!.includes('Perfil.dwg'))!;
    expect(dwg.querySelector('.tag')!.textContent!.trim()).toBe('Fora da análise');
    expect(dwg.querySelector('small')!.textContent!.trim()).toBe('DWG fora da análise');
  });

  it('diálogo: navega pelas subpastas, escolhe uma subpasta inteira e busca', async () => {
    const { f, el, store } = await create(WORKBOOK, { documents: [], summary: summary() });
    (el.querySelector('.prep .btn-primary') as HTMLButtonElement).click();
    http.expectOne('/api/opportunities/2/files').flush(NESTED);
    await f.whenStable();
    const tree = el.querySelector('.attach-tree')!;
    const level = (ul: Element) => [...ul.querySelectorAll(':scope > li')].map((li) => text(li.querySelector('.tree-row .nm, .pick .nm')!));
    const folder = (path: string) => el.querySelector(`button[aria-label="Abrir ${path}"], button[aria-label="Recolher ${path}"]`)!.closest('li')!;
    const open = async (path: string) => { (el.querySelector(`button[aria-label="Abrir ${path}"]`) as HTMLButtonElement).click(); await f.whenStable(); };

    expect(level(tree)).toEqual([COT, 'Leia-me.pdf']);
    expect(text(folder(COT).querySelector('.meta')!)).toBe('4 arquivos');
    expect(text(tree)).not.toContain('Fornecimentos');

    await open(COT);
    const sub = folder(COT).querySelector(':scope > ul')!;
    expect(level(sub)).toEqual(['Contratos', 'Fornecimentos', 'Propostas']);
    expect(text(folder(`${COT}/Contratos`).querySelector('.meta')!)).toBe('2 arquivos');
    expect(text(sub)).not.toContain('Capital GEO');

    await open(`${COT}/Contratos`);
    expect(level(folder(`${COT}/Contratos`).querySelector(':scope > ul')!)).toEqual(['Capital GEO', 'Aditivo.pdf']);

    (el.querySelector(`input[aria-label="Pasta inteira ${COT}/Contratos"]`) as HTMLInputElement).click();
    await f.whenStable();
    expect([...store.selected()].sort()).toEqual(['c1', 'c2']);
    const parent = el.querySelector(`input[aria-label="Pasta inteira ${COT}"]`) as HTMLInputElement;
    expect([parent.checked, parent.indeterminate]).toEqual([false, true]);
    expect(text(el.querySelector('.dialog-actions')!)).toContain('Anexar 2 documentos');

    store.search.set('sondagem');
    await f.whenStable();
    expect(level(tree)).toEqual([COT]);
    expect(level(folder(COT).querySelector(':scope > ul')!)).toEqual(['Propostas']);
    expect(level(folder(`${COT}/Propostas`).querySelector(':scope > ul')!)).toEqual(['Sondagem.pdf']);

    // Com a busca, a pasta inteira escolhe só o encontrado e mantém a escolha feita antes.
    const cot = () => el.querySelector(`input[aria-label="Pasta inteira ${COT}"]`) as HTMLInputElement;
    expect([cot().checked, cot().indeterminate]).toEqual([false, false]);
    cot().click();
    await f.whenStable();
    expect([...store.selected()].sort()).toEqual(['c1', 'c2', 'p1']);
    expect(cot().checked).toBe(true);
    cot().click();
    await f.whenStable();
    expect([...store.selected()].sort()).toEqual(['c1', 'c2']);
    cot().click();
    await f.whenStable();
    store.search.set('');
    await f.whenStable();
    expect([...store.selected()].sort()).toEqual(['c1', 'c2', 'p1']);
    expect([cot().checked, cot().indeterminate]).toEqual([false, true]);
  });
});
