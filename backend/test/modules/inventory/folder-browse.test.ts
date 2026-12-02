import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { breadcrumb, isBrowsableFolder, isInside, overlapReason, resolveBrowsePath, rootOverlap, samePath } from '../../../src/modules/inventory/domain/folder-browse.js';

const ROOT = path.resolve('/data/proposals');

describe('navegação de pastas para o registro', () => {
  it('caminho relativo dentro da raiz', () => {
    expect(resolveBrowsePath(ROOT, '')).toEqual({ absolute: ROOT, relative: '' });
    expect(resolveBrowsePath(ROOT, 'BRA-2026/')).toEqual({ absolute: path.join(ROOT, 'BRA-2026'), relative: 'BRA-2026' });
    expect(resolveBrowsePath(ROOT, 'BRA-2026\\004-2026')).toEqual({ absolute: path.join(ROOT, 'BRA-2026', '004-2026'), relative: 'BRA-2026/004-2026' });
  });

  it('recusa caminho absoluto, ".." e "." (nunca sai da raiz)', () => {
    expect(resolveBrowsePath(ROOT, '..')).toBeNull();
    expect(resolveBrowsePath(ROOT, 'BRA-2026/../../etc')).toBeNull();
    expect(resolveBrowsePath(ROOT, './BRA-2026')).toBeNull();
    expect(resolveBrowsePath(ROOT, '/etc')).toBeNull();
    expect(resolveBrowsePath(ROOT, 'C:/Windows')).toBeNull();
    expect(isInside(ROOT, path.join(ROOT, 'x'))).toBe(true);
    expect(isInside(ROOT, `${ROOT}-outra`)).toBe(false);
  });

  it('pastas ocultas e de sistema ficam de fora; trilha e comparação de caminhos', () => {
    expect(['BRA-2026', '.git', '$RECYCLE.BIN', 'System Volume Information', 'Cotações'].filter(isBrowsableFolder)).toEqual(['BRA-2026', 'Cotações']);
    expect(breadcrumb('proposals', 'BRA-2026/004-2026')).toEqual([
      { name: 'proposals', path: '' }, { name: 'BRA-2026', path: 'BRA-2026' }, { name: '004-2026', path: 'BRA-2026/004-2026' },
    ]);
    expect(samePath(path.join(ROOT, 'BRA-2026'), `${path.join(ROOT, 'BRA-2026')}/`)).toBe(true);
  });
});

describe('pastas raiz aninhadas', () => {
  const reg = [path.join(ROOT, 'BRA-2026')];
  it('contém, está dentro, mesma pasta e pasta vizinha', () => {
    expect(rootOverlap(ROOT, reg)).toEqual({ kind: 'contains', path: reg[0] });
    expect(rootOverlap(path.join(ROOT, 'BRA-2026', '004-2026'), reg)).toEqual({ kind: 'inside', path: reg[0] });
    expect(rootOverlap(path.join(ROOT, 'BRA-2026'), reg)).toBeNull();
    expect(rootOverlap(path.join(ROOT, 'BRA-2025'), reg)).toBeNull();
    expect(rootOverlap(path.join(ROOT, 'BRA-2026-old'), reg)).toBeNull();
    expect(overlapReason(ROOT, { kind: 'contains', path: reg[0] })).toContain('contém a pasta já registrada');
  });
});
