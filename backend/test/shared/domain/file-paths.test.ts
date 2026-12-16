import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileInRoot, isInside, pathKey, samePath } from '../../../src/shared/domain/file-paths.js';

const ROOT = path.resolve('/dados/BRA-2026');
const DRIVE = path.parse(ROOT).root;

describe('comparação de caminhos (add-native-folder-browse)', () => {
  it('sem separador no fim; no Windows, sem diferença de caixa', () => {
    expect(pathKey('C:\\Dados\\BRA-2026\\', 'win32')).toBe(pathKey('c:\\dados\\bra-2026', 'win32'));
    expect(samePath(ROOT, `${ROOT}${path.sep}`)).toBe(true);
    if (process.platform === 'win32') expect(samePath(ROOT, ROOT.toUpperCase())).toBe(true);
  });

  it('dentro da pasta, inclusive com raiz de unidade; pasta vizinha não', () => {
    expect(isInside(ROOT, path.join(ROOT, 'x'))).toBe(true);
    expect(isInside(ROOT, ROOT)).toBe(true);
    expect(isInside(ROOT, `${ROOT}-old`)).toBe(false);
    expect(isInside(DRIVE, ROOT)).toBe(true);
  });

  it('arquivo da oportunidade dentro da pasta raiz; fora dela é recusado', () => {
    expect(fileInRoot(ROOT, '004-2026', 'Cotações/a.xlsx')).toBe(path.join(ROOT, '004-2026', 'Cotações', 'a.xlsx'));
    expect(fileInRoot(DRIVE, 'BRA-2026', 'a.pdf')).toBe(path.join(DRIVE, 'BRA-2026', 'a.pdf'));
    expect(fileInRoot(ROOT, '..', 'x.pdf')).toBeNull();
    expect(fileInRoot(ROOT, '004-2026', '../../../x.pdf')).toBeNull();
    expect(fileInRoot(ROOT, '', '')).toBeNull();
  });
});
