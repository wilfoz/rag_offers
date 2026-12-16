import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../../../src/config/app-config.js';
import { BrowseFolders } from '../../../src/modules/inventory/application/browse-folders.use-case.js';
import type { FolderLister, RootFolderRepository } from '../../../src/modules/inventory/application/ports.js';

// Unidade com a pasta do Drive para desktop: "Meu Drive" tem o atalho BRA-2026.lnk, cujo destino fica em
// .shortcut-targets-by-id. Caminhos montados com path.resolve, para valerem também fora do Windows.
const DRIVE = path.parse(path.resolve('/')).root;
const MY_DRIVE = path.join(DRIVE, 'Meu Drive');
const TARGETS = path.join(DRIVE, '.shortcut-targets-by-id');
const BRA = path.join(TARGETS, '1ChV', 'BRA-2026');
const SYSTEM = { outputDir: path.join(DRIVE, 'app', 'saida'), templatesDir: path.join(DRIVE, 'app', 'templates') };

const tree: Record<string, { folders: string[]; links: string[] }> = {
  [DRIVE]: { folders: ['Meu Drive', 'app', '$RECYCLE.BIN', '.shortcut-targets-by-id'], links: [] },
  [MY_DRIVE]: { folders: ['Pessoal'], links: ['BRA-2026.lnk', 'Leilao 2025.lnk', 'contrato.pdf.lnk'] },
  [path.join(DRIVE, 'app')]: { folders: ['saida', 'templates'], links: [] },
  [BRA]: { folders: ['004-2026', '2026-050 - LT - ENGIE - Asa Branca'], links: [] },
};
const lister: FolderLister = {
  realPath: async (p) => (tree[p] ? p : null),
  entries: async (p) => tree[p] ?? { folders: [], links: [] },
  drives: async () => [DRIVE],
  shortcutTargets: async (root) => (root === DRIVE ? [{ id: '1ChV', name: 'BRA-2026', path: BRA }] : []),
};
const repo = (paths: { path: string; removed?: boolean }[]) => ({
  list: async () => paths.map((p, i) => ({ id: String(i + 1), path: p.path, removedAt: p.removed ? new Date() : null })),
}) as unknown as RootFolderRepository;

describe('configuração (add-native-folder-browse)', () => {
  it('caminhos resolvidos, BROWSE_ROOTS separado por ";" e endereço da API', () => {
    const c = readConfig({ DATABASE_URL: 'x', BROWSE_ROOTS: ` ${MY_DRIVE} ; ${BRA};`, OUTPUT_DIR: './saida' });
    expect(c.browseRoots.map((p) => p.toLowerCase())).toEqual([MY_DRIVE, BRA].map((p) => p.toLowerCase()));
    expect(c.outputDir.toLowerCase()).toBe(path.resolve('./saida').toLowerCase());
    if (process.platform === 'win32') expect(readConfig({ DATABASE_URL: 'x', OUTPUT_DIR: 'c:\\saida' }).outputDir).toBe('C:\\saida');
    expect(c.templatesDir.toLowerCase()).toBe(path.resolve('./templates').toLowerCase());
    expect(c.apiHost).toBe('0.0.0.0');
    expect(readConfig({ DATABASE_URL: 'x', API_HOST: '127.0.0.1' }).browseRoots).toEqual([]);
  });
});

describe('listagem a partir de "Este computador"', () => {
  const browse = new BrowseFolders([], lister, repo([{ path: BRA }]), SYSTEM);

  it('sem caminho: as unidades', async () => {
    const l = await browse.execute('');
    expect([l.path, l.breadcrumb]).toEqual([null, [{ name: 'Este computador', path: '' }]]);
    expect(l.folders.map((f) => [f.path, f.containsRegistered])).toEqual([[DRIVE, true]]);
  });

  it('raiz da unidade: sem pastas ocultas e de sistema; bloqueada por conter a pasta registrada', async () => {
    const l = await browse.execute(DRIVE);
    expect(l.folders.map((f) => f.name)).toEqual(['app', 'Meu Drive']);
    expect(l.blocked).toContain('contém a pasta já registrada');
  });

  it('atalho do Drive aparece como pasta e abre o destino', async () => {
    const l = await browse.execute(MY_DRIVE);
    expect(l.folders.map((f) => [f.name, f.path, f.shortcut, f.registered])).toEqual([
      ['BRA-2026', BRA, true, true], ['Pessoal', path.join(MY_DRIVE, 'Pessoal'), false, false],
    ]);
    const inner = await browse.execute(BRA);
    expect([inner.path, inner.registered, inner.blocked]).toEqual([BRA, true, null]);
    expect(inner.breadcrumb.map((c) => c.name)).toEqual(['Este computador', DRIVE, '.shortcut-targets-by-id', '1ChV', 'BRA-2026']);
  });

  it('pasta que contém a pasta de destino é bloqueada', async () => {
    const free = new BrowseFolders([], lister, repo([]), SYSTEM);
    expect((await free.execute(path.join(DRIVE, 'app'))).blocked).toContain('pasta de destino');
  });

  it('pasta registrada com outra caixa aparece registrada (Windows)', async () => {
    if (process.platform !== 'win32') return;
    const upper = new BrowseFolders([], lister, repo([{ path: BRA.toUpperCase() }]), SYSTEM);
    expect((await upper.execute(BRA)).registered).toBe(true);
  });

  it('recusa caminho relativo, com ".." e fora dos locais; pasta inexistente', async () => {
    await expect(browse.execute('Meu Drive')).rejects.toThrow(/fora dos locais/);
    await expect(browse.execute(`${MY_DRIVE}${path.sep}..${path.sep}app`)).rejects.toThrow(/fora dos locais/);
    const limited = new BrowseFolders([MY_DRIVE], lister, repo([]), SYSTEM);
    await expect(limited.execute(DRIVE)).rejects.toThrow(/fora dos locais/);
    // Com BROWSE_ROOTS só em "Meu Drive", o atalho cujo destino fica fora dele não aparece.
    expect((await limited.execute(MY_DRIVE)).folders.map((f) => f.name)).toEqual(['Pessoal']);
    await expect(browse.execute(path.join(DRIVE, 'nao-existe'))).rejects.toThrow(/não existe/);
  });
});
