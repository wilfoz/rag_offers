import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { FolderListing, Opportunity, RootFolder } from '../../core/api/api.types';
import { OpportunitiesPage, analysisProgress } from './opportunities-page';

const base = { rootFolderId: '1', rootFolder: '/data/proposals/BRA-2026', attached: 0, attachedAnalyzable: 0, analyzed: 0, changedPending: 0, outOfScope: 0,
  cloudOnly: 0, lastAnalysisAt: null, running: 0, queued: 0, selections: [], analysisStatus: 'not_analyzed' as const };
const OPPORTUNITIES: Opportunity[] = [
  { ...base, id: '1', folder: '004-2026', category: 'auction_study', code: '004-2026', projectType: null, client: null, project: null,
    files: 237, pending: 230, costVersions: 9 },
  { ...base, id: '2', folder: '2026-050 - LT - ENGIE - Asa Branca', category: 'proposal', code: '2026-050', projectType: 'LT', client: 'ENGIE',
    project: 'Asa Branca', files: 1368, pending: 1300, costVersions: 20,
    selections: [{ scope: '', role: 'current', reidi: 'with_reidi', fileId: '9', name: 'Calculo LT_R2.xlsm', revision: 'R2' }] },
];
const ROOT_FOLDER: RootFolder = {
  id: '1', path: 'G:\\Propostas\\BRA-2026', removedAt: null, name: 'BRA-2026', readOnly: true, registeredAt: '2026-11-27T12:00:00Z', opportunities: 2,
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
    expect(el.textContent).toContain('G:\\Propostas\\BRA-2026');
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

  // Navegação a partir de "Este computador" (add-native-folder-browse): G:\ tem "Meu Drive", com o atalho BRA-2026.
  const BRA = 'G:\\.shortcut-targets-by-id\\1ChV\\BRA-2026';
  const folder = (name: string, path: string, extra: Partial<FolderListing['folders'][number]> = {}) =>
    ({ name, path, shortcut: false, registered: false, removed: false, containsRegistered: false, ...extra });
  const COMPUTER: FolderListing = {
    path: null, registered: false, removed: false, blocked: null, breadcrumb: [{ name: 'Este computador', path: '' }],
    folders: [folder('C:\\', 'C:\\'), folder('G:\\', 'G:\\', { containsRegistered: true })],
  };
  const MY_DRIVE: FolderListing = {
    path: 'G:\\Meu Drive', registered: false, removed: false, blocked: null,
    breadcrumb: [{ name: 'Este computador', path: '' }, { name: 'G:\\', path: 'G:\\' }, { name: 'Meu Drive', path: 'G:\\Meu Drive' }],
    folders: [folder('BRA-2026', BRA, { shortcut: true }), folder('Pessoal', 'G:\\Meu Drive\\Pessoal')],
  };
  const TARGET: FolderListing = {
    path: BRA, registered: false, removed: false, blocked: null,
    breadcrumb: [{ name: 'Este computador', path: '' }, { name: 'G:\\', path: 'G:\\' }, { name: '.shortcut-targets-by-id', path: 'G:\\.shortcut-targets-by-id' },
      { name: '1ChV', path: 'G:\\.shortcut-targets-by-id\\1ChV' }, { name: 'BRA-2026', path: BRA }],
    folders: [folder('004-2026', `${BRA}\\004-2026`)],
  };
  const folders = (path: string) => (r: { url: string; params: { get(k: string): string | null } }) => r.url === '/api/folders' && r.params.get('path') === path;

  it('navega de "Este computador" pelo atalho do Drive e registra o caminho real', async () => {
    const f = await create();
    f.componentInstance.openDialog();
    f.componentInstance.addFolder();
    http.expectOne(folders('')).flush(COMPUTER);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    // Em "Este computador" não há pasta a registrar.
    expect(el.querySelector<HTMLButtonElement>('.dialog-actions .btn-primary')!.disabled).toBe(true);
    expect(el.querySelector('.register-path')!.textContent).toContain('Escolha uma unidade');
    expect([...el.querySelectorAll('.folder-list .folder-name')].map((n) => n.textContent!.trim())).toEqual(['C:\\', 'G:\\']);
    expect(el.querySelectorAll('.folder-list .folder')[1].textContent).toContain('Contém pasta registrada');
    f.componentInstance.browse('G:\\Meu Drive');
    http.expectOne(folders('G:\\Meu Drive')).flush(MY_DRIVE);
    await f.whenStable();
    const items = [...el.querySelectorAll<HTMLButtonElement>('.folder-list .folder')];
    expect(items[0].textContent).toContain('Atalho do Drive');
    expect(items[1].textContent).not.toContain('Atalho do Drive');
    items[0].click();
    http.expectOne(folders(BRA)).flush(TARGET);
    await f.whenStable();
    expect(el.querySelector('.register-path')!.textContent!.trim()).toBe(BRA);
    expect([...el.querySelectorAll('.crumbs .crumb')].map((c) => c.textContent!.trim()))
      .toEqual(['Este computador', 'G:\\', '.shortcut-targets-by-id', '1ChV', 'BRA-2026']);
    expect(el.textContent).not.toContain('copie-a');
    // Voltar pela trilha até "Este computador".
    el.querySelector<HTMLButtonElement>('.crumbs button.crumb')!.click();
    http.expectOne(folders('')).flush(COMPUTER);
    await f.whenStable();
    f.componentInstance['listing'].set(TARGET);
    f.componentInstance['path'].set(BRA);
    const p = f.componentInstance.register();
    const req = http.expectOne('/api/root-folders');
    expect(req.request.body).toEqual({ path: BRA });
    req.flush({ rootFolder: ROOT_FOLDER, task: { id: '1', type: 'inventory_root_folder', status: 'pending', attempts: 0, error: null, createdAt: '', startedAt: null }, alreadyRegistered: false });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/root-folders').flush([ROOT_FOLDER]);
    http.expectOne('/api/opportunities').flush(OPPORTUNITIES);
    await p;
    // Volta à lista das pastas, com o diálogo aberto.
    expect([f.componentInstance['dialogOpen'](), f.componentInstance['view']()]).toEqual([true, 'list']);
  });

  it('pasta bloqueada mostra o motivo; "Atualizar lista" relê a pasta aberta sem fechar o diálogo', async () => {
    const f = await create();
    f.componentInstance.openDialog();
    f.componentInstance.addFolder();
    http.expectOne(folders('')).flush(COMPUTER);
    await f.whenStable();
    f.componentInstance.browse('G:\\');
    const reason = 'A pasta "G:\\" contém a pasta já registrada "G:\\Propostas\\BRA-2026": os mesmos arquivos seriam inventariados duas vezes.';
    http.expectOne(folders('G:\\')).flush({ ...MY_DRIVE, path: 'G:\\', blocked: reason, folders: [folder('Meu Drive', 'G:\\Meu Drive')] });
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector<HTMLButtonElement>('.dialog-actions .btn-primary')!.disabled).toBe(true);
    expect(el.querySelector('.dialog-body [role=status]')!.textContent).toContain('contém a pasta já registrada');
    el.querySelector<HTMLButtonElement>('.browse-head .refresh')!.click();
    http.expectOne(folders('G:\\')).flush({ ...MY_DRIVE, path: 'G:\\', blocked: reason, folders: [folder('Meu Drive', 'G:\\Meu Drive'), folder('Nova', 'G:\\Nova')] });
    await f.whenStable();
    expect([...el.querySelectorAll('.folder-list .folder-name')].map((n) => n.textContent!.trim())).toEqual(['Meu Drive', 'Nova']);
    expect(f.componentInstance['dialogOpen']()).toBe(true);
  });

  it('lista de pastas registradas mostra o caminho real, sem a marca "Montada com escrita"', async () => {
    TestBed.configureTestingModule({ imports: [OpportunitiesPage], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(OpportunitiesPage);
    f.detectChanges();
    http.expectOne('/api/root-folders').flush([{ ...ROOT_FOLDER, readOnly: false }]);
    http.expectOne('/api/opportunities').flush([]);
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('G:\\Propostas\\BRA-2026');
    expect(f.nativeElement.textContent).not.toContain('Montada com escrita');
  });

  describe('diálogo "Pastas de propostas"', () => {
    const REMOVED: RootFolder = { ...ROOT_FOLDER, id: '2', path: 'C:\\dados\\BRA-2025', name: 'BRA-2025',
      removedAt: '2026-12-02T12:00:00Z', opportunities: 0 };
    async function openList() {
      TestBed.configureTestingModule({ imports: [OpportunitiesPage], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
      http = TestBed.inject(HttpTestingController);
      const f = TestBed.createComponent(OpportunitiesPage);
      f.detectChanges();
      http.expectOne('/api/root-folders').flush([ROOT_FOLDER, REMOVED]);
      http.expectOne('/api/opportunities').flush(OPPORTUNITIES);
      await new Promise((r) => setTimeout(r));
      f.componentInstance.openDialog();
      await f.whenStable();
      return { f, el: f.nativeElement as HTMLElement };
    }
    const reload = async () => {
      await new Promise((r) => setTimeout(r));
      http.expectOne('/api/root-folders').flush([ROOT_FOLDER]);
      http.expectOne('/api/opportunities').flush(OPPORTUNITIES);
    };
    const buttons = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('.folders-dialog button')].filter((b) => b.textContent!.trim() === text);

    it('abre na lista: registradas e removidas, sem ir ao servidor de pastas; a página só mostra as ativas', async () => {
      const { el } = await openList();
      const lists = el.querySelectorAll('.folder-list.managed');
      expect(lists.length).toBe(2);
      expect(lists[0].textContent).toContain('G:\\Propostas\\BRA-2026');
      expect(lists[1].textContent).toContain('C:\\dados\\BRA-2025');
      expect(lists[1].textContent).toContain('dados guardados');
      expect(el.querySelector('.sec')!.textContent).toContain('1 pasta');
      http.expectNone('/api/folders');
      expect(buttons(el, 'Adicionar pasta').length).toBe(1);
    });

    it('remover pede confirmação na linha e chama DELETE', async () => {
      const { f, el } = await openList();
      buttons(el, 'Remover')[0].click();
      await f.whenStable();
      expect(el.querySelector('.confirm-box')!.textContent).toContain('Os dados ficam guardados');
      const p = f.componentInstance.remove(ROOT_FOLDER);
      http.expectOne((r) => r.method === 'DELETE' && r.url === '/api/root-folders/1').flush({ rootFolder: { ...ROOT_FOLDER, removedAt: 'x' }, cancelledTasks: 0 });
      await reload();
      await p;
      expect(f.componentInstance['confirming']()).toBeNull();
    });

    it('reativar registra de novo o caminho da pasta removida', async () => {
      const { f, el } = await openList();
      buttons(el, 'Reativar')[0].click();
      const req = http.expectOne((r) => r.method === 'POST' && r.url === '/api/root-folders');
      expect(req.request.body).toEqual({ path: 'C:\\dados\\BRA-2025' });
      req.flush({ rootFolder: { ...REMOVED, removedAt: null }, task: {}, alreadyRegistered: true, reactivated: true });
      await reload();
      await f.whenStable();
    });

    it('apagar dados só habilita com o nome digitado', async () => {
      const { f, el } = await openList();
      buttons(el, 'Apagar dados')[0].click();
      await f.whenStable();
      const confirmBtn = () => el.querySelector<HTMLButtonElement>('.confirm-box .btn-primary')!;
      expect(confirmBtn().disabled).toBe(true);
      f.componentInstance['purgeName'].set('bra-2025');
      await f.whenStable();
      expect(confirmBtn().disabled).toBe(true);
      f.componentInstance['purgeName'].set('BRA-2025');
      await f.whenStable();
      expect(confirmBtn().disabled).toBe(false);
      confirmBtn().click();
      const req = http.expectOne((r) => r.method === 'POST' && r.url === '/api/root-folders/2/purge');
      expect(req.request.body).toEqual({ name: 'BRA-2025' });
      req.flush({ rootFolderId: '2', name: 'BRA-2025', files: 10 });
      await reload();
    });

    it('"Adicionar pasta" abre o navegador e "Voltar" retorna à lista', async () => {
      const { f, el } = await openList();
      buttons(el, 'Adicionar pasta')[0].click();
      http.expectOne(folders('')).flush(COMPUTER);
      await f.whenStable();
      expect(el.querySelector('.dialog-title')!.textContent).toBe('Adicionar pasta');
      expect(el.querySelector('.crumbs')!.textContent!.trim()).toBe('Este computador');
      buttons(el, 'Voltar')[0].click();
      await f.whenStable();
      expect(el.querySelector('.dialog-title')!.textContent).toBe('Pastas de propostas');
    });
  });

  it('registro recusado mostra o motivo', async () => {
    const f = await create();
    f.componentInstance.openDialog();
    f.componentInstance.addFolder();
    http.expectOne(folders('')).flush(COMPUTER);
    await f.whenStable();
    f.componentInstance.browse(BRA);
    http.expectOne(folders(BRA)).flush(TARGET);
    await f.whenStable();
    const p = f.componentInstance.register();
    http.expectOne('/api/root-folders').flush({ message: 'A pasta "/nao/existe" não existe.' }, { status: 400, statusText: 'Bad Request' });
    await p;
    await f.whenStable();
    expect(f.componentInstance['dialogOpen']()).toBe(true);
    expect(f.nativeElement.querySelector('.dialog [role=alert]').textContent).toContain('não existe');
  });

  describe('andamento da análise (add-analysis-progress)', () => {
    it('anexados analisados sobre anexados analisáveis (add-proposal-documents)', () => {
      expect(analysisProgress([{ attachedAnalyzable: 20, pending: 15, queued: 15 }])).toEqual({ done: 5, analyzable: 20, queued: 15, percent: 25 });
      expect(analysisProgress([{ attachedAnalyzable: 0, pending: 0, queued: 0 }]).percent).toBe(0);
      expect(analysisProgress([
        { attachedAnalyzable: 10, pending: 10, queued: 10 },
        { attachedAnalyzable: 30, pending: 0, queued: 1 },
      ])).toEqual({ done: 30, analyzable: 40, queued: 11, percent: 75 });
    });

    it('oportunidade sem anexos: nenhum anexado, sem "a analisar"', async () => {
      const f = await create();
      const rows = [...(f.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map((t) => t.textContent!.replace(/\s+/g, ' ').trim());
      expect(rows[0]).toContain('237 arquivos · nenhum anexado');
      expect(rows[0]).not.toContain('a analisar');
    });

    it('mostra a barra e o resumo durante a análise e para de atualizar quando a fila esvazia', async () => {
      TestBed.configureTestingModule({ imports: [OpportunitiesPage], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
      http = TestBed.inject(HttpTestingController);
      const f = TestBed.createComponent(OpportunitiesPage);
      f.detectChanges();
      const busy = { ...OPPORTUNITIES[1], files: 102, outOfScope: 1, cloudOnly: 1, attached: 102, attachedAnalyzable: 100, pending: 60, analyzed: 40, queued: 60, running: 1, analysisStatus: 'analyzing' as const };
      http.expectOne('/api/root-folders').flush([ROOT_FOLDER]);
      http.expectOne('/api/opportunities').flush([OPPORTUNITIES[0], busy]);
      await new Promise((r) => setTimeout(r));
      await f.whenStable();
      const el = f.nativeElement as HTMLElement;
      const summary = el.querySelector('.analysis-progress')!;
      const text = summary.textContent!.replace(/\s+/g, ' ');
      expect(text).toContain('Análise em andamento');
      expect(text).toContain('1 oportunidade · 60 arquivos na fila');
      expect(summary.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('40');
      const rows = el.querySelectorAll('tbody tr');
      expect(rows[0].querySelector('.progress')).toBeNull();
      expect(rows[1].querySelector('.progress-text')!.textContent!.trim()).toBe('40 de 100 analisados · 60 na fila');
      expect(rows[1].querySelector('[role=progressbar] > div')!.getAttribute('style')).toContain('width: 40%');
      // Enquanto houver fila, a página se atualiza sozinha.
      expect(f.componentInstance['timer']).not.toBeNull();

      const p = f.componentInstance.load();
      http.expectOne('/api/root-folders').flush([ROOT_FOLDER]);
      http.expectOne('/api/opportunities').flush([OPPORTUNITIES[0], { ...busy, pending: 0, analyzed: 100, queued: 0, running: 0, analysisStatus: 'analyzed' }]);
      await p;
      await f.whenStable();
      expect(el.querySelector('.analysis-progress')).toBeNull();
      expect(el.querySelector('tbody .progress')).toBeNull();
      expect(f.componentInstance['timer']).toBeNull();
    });
  });
});
