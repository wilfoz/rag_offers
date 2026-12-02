import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Opportunity, RootFolder } from '../../core/api/api.types';
import { OpportunitiesPage } from './opportunities-page';

const base = { rootFolderId: '1', rootFolder: '/data/proposals/BRA-2026', analyzed: 0, changedPending: 0, outOfScope: 0,
  cloudOnly: 0, lastAnalysisAt: null, running: 0, selections: [], analysisStatus: 'not_analyzed' as const };
const OPPORTUNITIES: Opportunity[] = [
  { ...base, id: '1', folder: '004-2026', category: 'auction_study', code: '004-2026', projectType: null, client: null, project: null,
    files: 237, pending: 230, costVersions: 9 },
  { ...base, id: '2', folder: '2026-050 - LT - ENGIE - Asa Branca', category: 'proposal', code: '2026-050', projectType: 'LT', client: 'ENGIE',
    project: 'Asa Branca', files: 1368, pending: 1300, costVersions: 20,
    selections: [{ scope: '', role: 'current', reidi: 'with_reidi', fileId: '9', name: 'Calculo LT_R2.xlsm', revision: 'R2' }] },
];
const ROOT_FOLDER: RootFolder = {
  id: '1', path: '/data/proposals/BRA-2026', name: 'BRA-2026', readOnly: true, registeredAt: '2026-11-27T12:00:00Z', opportunities: 2,
  lastTask: { id: '1', status: 'completed', attempts: 1, error: null, createdAt: '2026-11-27T12:00:00Z', startedAt: '2026-11-27T12:00:01Z' },
  lastInventory: { id: '1', status: 'completed', startedAt: '2026-11-27T12:00:01Z', finishedAt: '2026-11-27T12:01:00Z', opportunities: 2,
    files: 1605, added: 1605, changed: 0, unchanged: 0, removed: 0, outOfScope: 12, cloudOnly: 0, queued: 1593, errors: [], error: null },
};

describe('OpportunitiesPage', () => {
  let http: HttpTestingController;

  async function create() {
    TestBed.configureTestingModule({
      imports: [OpportunitiesPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(OpportunitiesPage);
    f.detectChanges();
    http.expectOne('/api/root-folders').flush([ROOT_FOLDER]);
    http.expectOne('/api/opportunities').flush(OPPORTUNITIES);
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    return f;
  }

  it('mostra a pasta registrada, o último inventário e a lista', async () => {
    const f = await create();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('/data/proposals/BRA-2026');
    expect(el.textContent).toContain('1.605 novos');
    expect(el.textContent).toContain('12 arquivos DWG');
    const rows = [...el.querySelectorAll('tbody tr')].map((t) => t.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows[0]).toContain('004-2026 · Estudo de leilão');
    expect(rows[0]).toContain('cliente e empreendimento pendentes');
    expect(rows[0]).toContain('Indicar · 9 versões');
    expect(rows[1]).toContain('2026-050 · ENGIE');
    expect(rows[1]).toContain('R2 · com REIDI');
    expect(el.querySelector('tbody tr:nth-child(2) a[href="/opportunities/2"]')!.textContent).toContain('Abrir');
  });

  it('busca e filtro', async () => {
    const f = await create();
    f.componentInstance['search'].set('engie');
    await f.whenStable();
    const rows = f.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('2026-050 · ENGIE');
    f.componentInstance['search'].set('');
    f.componentInstance['statusFilter'].set('analyzed');
    await f.whenStable();
    expect(f.nativeElement.querySelector('tbody').textContent).toContain('Nenhuma oportunidade com esses filtros.');
  });

  const listing = (path: string, folders: string[], registered: string[] = []) => ({
    root: '/data/proposals', path, absolutePath: path ? `/data/proposals/${path}` : '/data/proposals', registered: registered.includes(path),
    blocked: !path && registered.length ? 'A pasta "/data/proposals" contém a pasta já registrada "/data/proposals/' + registered[0] + '": os mesmos arquivos seriam inventariados duas vezes.' : null,
    breadcrumb: [{ name: 'proposals', path: '' }, ...path.split('/').filter(Boolean).map((n, i, a) => ({ name: n, path: a.slice(0, i + 1).join('/') }))],
    folders: folders.map((n) => { const p = path ? `${path}/${n}` : n; return { name: n, path: p, absolutePath: `/data/proposals/${p}`, registered: registered.includes(p), containsRegistered: false }; }),
  });

  it('registro por navegação: entra na pasta, volta pela trilha e registra a pasta aberta', async () => {
    const f = await create();
    f.componentInstance.openDialog();
    http.expectOne((r) => r.url === '/api/folders' && r.params.get('path') === '').flush(listing('', ['BRA-2026', 'BRA-2025'], ['BRA-2025']));
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    // Na raiz, que contém a pasta registrada BRA-2025, o registro fica desabilitado e o motivo aparece.
    expect(el.querySelector<HTMLButtonElement>('.dialog-actions .btn-primary')!.disabled).toBe(true);
    expect(el.querySelector('.dialog-body [role=status]')!.textContent).toContain('contém a pasta já registrada');
    const items = [...el.querySelectorAll<HTMLButtonElement>('.folder-list .folder')];
    expect(items.map((b) => [b.querySelector('.folder-name')!.textContent!.trim(), !!b.querySelector('.tag')])).toEqual([['BRA-2026', false], ['BRA-2025', true]]);
    items[0].click();
    http.expectOne((r) => r.url === '/api/folders' && r.params.get('path') === 'BRA-2026').flush(listing('BRA-2026', ['2026-050 - LT - ENGIE - Asa Branca']));
    await f.whenStable();
    expect([...el.querySelectorAll('.crumbs .crumb')].map((c) => c.textContent!.trim())).toEqual(['proposals', 'BRA-2026']);
    const p = f.componentInstance.register();
    const req = http.expectOne('/api/root-folders');
    expect(req.request.body).toEqual({ path: '/data/proposals/BRA-2026' });
    req.flush({ rootFolder: ROOT_FOLDER, task: { id: '1', type: 'inventory_root_folder', status: 'pending', attempts: 0, error: null, createdAt: '', startedAt: null }, alreadyRegistered: false });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/root-folders').flush([ROOT_FOLDER]);
    http.expectOne('/api/opportunities').flush(OPPORTUNITIES);
    await p;
    expect(f.componentInstance['dialogOpen']()).toBe(false);
  });

  it('registro recusado mostra o motivo', async () => {
    const f = await create();
    f.componentInstance.openDialog();
    http.expectOne((r) => r.url === '/api/folders').flush(listing('BRA-2026', []));
    await f.whenStable();
    const p = f.componentInstance.register();
    http.expectOne('/api/root-folders').flush({ message: 'A pasta "/nao/existe" não existe.' }, { status: 400, statusText: 'Bad Request' });
    await p;
    await f.whenStable();
    expect(f.componentInstance['dialogOpen']()).toBe(true);
    expect(f.nativeElement.querySelector('.dialog [role=alert]').textContent).toContain('não existe');
  });
});
