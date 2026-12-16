import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  breadcrumb, COMPUTER_NAME, driveShortcuts, locationOf, normalizeFolderPath, resolveBrowsePath, toLocation,
} from '../../../src/modules/inventory/domain/browse-locations.js';
import { isBrowsableFolder, overlapReason, rootOverlap, systemFolderReason } from '../../../src/modules/inventory/domain/folder-browse.js';

// Caminhos montados com path.resolve, para valerem no Windows (C:\dados) e fora dele (/dados).
const DRIVE = path.parse(path.resolve('/')).root;
const DATA = path.resolve('/dados');
const LOCATIONS = [toLocation(DATA)];

describe('navegação pelas pastas do computador (add-native-folder-browse)', () => {
  it('caminho absoluto dentro de um local, sem separador no fim', () => {
    expect(resolveBrowsePath(LOCATIONS, `${DATA}${path.sep}BRA-2026${path.sep}`)).toEqual({ absolute: path.join(DATA, 'BRA-2026'), location: LOCATIONS[0] });
    expect(resolveBrowsePath(LOCATIONS, DATA)?.absolute).toBe(DATA);
  });

  it('recusa caminho relativo, "." e "..", e caminho fora dos locais', () => {
    expect(resolveBrowsePath(LOCATIONS, '')).toBeNull();
    expect(resolveBrowsePath(LOCATIONS, 'BRA-2026')).toBeNull();
    expect(resolveBrowsePath(LOCATIONS, path.join(DATA, 'BRA-2026') + `${path.sep}..${path.sep}..${path.sep}etc`)).toBeNull();
    expect(resolveBrowsePath(LOCATIONS, `${DATA}${path.sep}.${path.sep}BRA-2026`)).toBeNull();
    expect(resolveBrowsePath(LOCATIONS, path.resolve('/outra'))).toBeNull();
    expect(resolveBrowsePath(LOCATIONS, `${DATA}-outra`)).toBeNull();
  });

  it('raiz de unidade contém toda a unidade e não perde o separador', () => {
    const drive = [toLocation(DRIVE)];
    expect(normalizeFolderPath(DRIVE)).toBe(DRIVE);
    expect(locationOf(drive, path.join(DRIVE, 'Meu Drive', 'BRA-2026'))).toEqual(drive[0]);
    expect(resolveBrowsePath(drive, DRIVE)?.absolute).toBe(DRIVE);
  });

  it('o local mais específico é o da pasta', () => {
    const both = [toLocation(DRIVE), toLocation(DATA)];
    expect(locationOf(both, path.join(DATA, 'x'))?.path).toBe(DATA);
  });

  it('trilha: "Este computador", o local e cada nível', () => {
    expect(breadcrumb(LOCATIONS[0], path.join(DATA, 'BRA-2026', '004-2026'))).toEqual([
      { name: COMPUTER_NAME, path: '' },
      { name: DATA, path: DATA },
      { name: 'BRA-2026', path: path.join(DATA, 'BRA-2026') },
      { name: '004-2026', path: path.join(DATA, 'BRA-2026', '004-2026') },
    ]);
    expect(breadcrumb(LOCATIONS[0], DATA)).toHaveLength(2);
  });

  it('pastas ocultas e de sistema ficam de fora', () => {
    expect(['BRA-2026', '.git', '.shortcut-targets-by-id', '$RECYCLE.BIN', 'System Volume Information', 'Cotações'].filter(isBrowsableFolder))
      .toEqual(['BRA-2026', 'Cotações']);
  });
});

describe('atalhos de pasta do Google Drive', () => {
  const T = (id: string, name: string) => ({ id, name, path: path.join(DRIVE, '.shortcut-targets-by-id', id, name) });

  it('liga "X.lnk" ao destino de mesmo nome', () => {
    expect(driveShortcuts(['BRA-2026.lnk', 'planilha.xlsx'], [T('1ChV', 'BRA-2026'), T('9xyz', 'BRA-2025')]))
      .toEqual([{ name: 'BRA-2026', path: T('1ChV', 'BRA-2026').path, targetId: '1ChV' }]);
  });

  it('dois destinos de mesmo nome aparecem com o identificador; sem destino não aparece', () => {
    const out = driveShortcuts(['Leilao.LNK', 'Contrato.lnk'], [T('a1', 'Leilao'), T('b2', 'Leilao')]);
    expect(out.map((s) => s.name)).toEqual(['Leilao (a1)', 'Leilao (b2)']);
  });
});

describe('pastas raiz aninhadas e pastas do sistema', () => {
  const reg = [path.join(DATA, 'BRA-2026')];
  it('contém, está dentro, mesma pasta e pasta vizinha', () => {
    expect(rootOverlap(DATA, reg)).toEqual({ kind: 'contains', path: reg[0] });
    expect(rootOverlap(path.join(DATA, 'BRA-2026', '004-2026'), reg)).toEqual({ kind: 'inside', path: reg[0] });
    expect(rootOverlap(path.join(DATA, 'BRA-2026'), reg)).toBeNull();
    expect(rootOverlap(path.join(DATA, 'BRA-2026-old'), reg)).toBeNull();
    expect(rootOverlap(DRIVE, reg)).toEqual({ kind: 'contains', path: reg[0] });
    expect(overlapReason(DATA, { kind: 'contains', path: reg[0] })).toContain('contém a pasta já registrada');
  });

  it('recusa pasta que contém a pasta de destino ou a de templates', () => {
    const system = { outputDir: path.join(DATA, 'app', 'saida'), templatesDir: path.join(DATA, 'app', 'templates') };
    expect(systemFolderReason(DRIVE, system)).toContain('pasta de destino');
    expect(systemFolderReason(path.join(DATA, 'app', 'templates'), system)).toContain('pasta de templates');
    expect(systemFolderReason(path.join(DATA, 'BRA-2026'), system)).toBeNull();
  });
});
