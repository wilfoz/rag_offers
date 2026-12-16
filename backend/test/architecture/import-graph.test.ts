import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildImportGraph, classify, parseImports, SPREADSHEETS_PACKAGE } from '../../scripts/import-graph.mjs';

describe('parseImports', () => {
  const source = [
    "import { Inject } from '@nestjs/common';",
    "import type { Change } from '../application/ports.js';",
    "import { type WorkbookRef } from './workbook.js';",
    "import { readWorkbook } from '@rag-ofertas/spreadsheets';",
    "export { toVectorLiteral } from './vector.js';",
    "export type { Task } from './task.js';",
    "export async function load() { return import('./lazy.js'); }",
    "import './side-effect.js';",
  ].join('\n');
  const found = parseImports(source);
  const bySpec = Object.fromEntries(found.map((i) => [i.specifier, i]));

  it('reconhece import estático, import type, export ... from e import() dinâmico', () => {
    expect(bySpec['@nestjs/common']).toEqual({ specifier: '@nestjs/common', kind: 'import', typeOnly: false });
    expect(bySpec['../application/ports.js']).toMatchObject({ kind: 'import', typeOnly: true });
    expect(bySpec['./workbook.js']).toMatchObject({ kind: 'import', typeOnly: true });
    expect(bySpec['./vector.js']).toMatchObject({ kind: 'export', typeOnly: false });
    expect(bySpec['./task.js']).toMatchObject({ kind: 'export', typeOnly: true });
    expect(bySpec['./lazy.js']).toMatchObject({ kind: 'dynamic' });
    expect(bySpec['./side-effect.js']).toMatchObject({ kind: 'import', typeOnly: false });
  });

  it('reconhece o pacote de planilhas', () => {
    expect(bySpec[SPREADSHEETS_PACKAGE]).toMatchObject({ kind: 'import', typeOnly: false });
  });
});

describe('classify', () => {
  it('classifica por módulo e camada', () => {
    expect(classify('modules/inventory/domain/entities.ts')).toMatchObject({ module: 'inventory', layer: 'domain' });
    expect(classify('modules/inventory/infrastructure/cli/x.ts')).toMatchObject({ module: 'inventory', layer: 'infrastructure' });
    expect(classify('modules/inventory/inventory.module.ts')).toMatchObject({ module: 'inventory', layer: 'composition' });
    expect(classify('shared/database/database.ts')).toMatchObject({ module: 'shared', layer: 'database' });
    expect(classify('shared/database/database.module.ts')).toMatchObject({ module: 'shared', layer: 'composition' });
    expect(classify('shared/application/output-store.port.ts')).toMatchObject({ module: 'shared', layer: 'application' });
    expect(classify('shared/queue/domain/task.ts')).toMatchObject({ module: 'shared', layer: 'domain', group: 'shared/queue' });
    expect(classify('cli/compare-providers.ts')).toMatchObject({ module: 'cli', layer: 'cli' });
    expect(classify('app.module.ts')).toMatchObject({ module: 'root', layer: 'root' });
    expect(classify('config/app-config.ts')).toMatchObject({ module: 'config', layer: 'config' });
  });
});

describe('buildImportGraph', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-graph-'));
  const write = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('resolve os imports relativos para os arquivos .ts e separa os pacotes externos', () => {
    write('modules/a/domain/x.ts', "import type { Y } from '../application/y.js';\nexport { z } from './z/index.js';\nexport const f = () => import('../../b/b.module.js');\nimport { r } from '@rag-ofertas/spreadsheets/sub';\n");
    write('modules/a/application/y.ts', 'export interface Y { a: number }\n');
    write('modules/a/domain/z/index.ts', 'export const z = 1;\n');
    write('modules/b/b.module.ts', 'export class B {}\n');
    const g = buildImportGraph(dir);
    const out = g.edges.filter((e) => e.from === 'modules/a/domain/x.ts');
    expect(out).toEqual(expect.arrayContaining([
      expect.objectContaining({ to: 'modules/a/application/y.ts', typeOnly: true, kind: 'import' }),
      expect.objectContaining({ to: 'modules/a/domain/z/index.ts', kind: 'export' }),
      expect.objectContaining({ to: 'modules/b/b.module.ts', kind: 'dynamic' }),
      expect.objectContaining({ to: null, external: SPREADSHEETS_PACKAGE }),
    ]));
    expect(g.files.find((f) => f.path === 'modules/b/b.module.ts')).toMatchObject({ module: 'b', layer: 'composition' });
  });

  it('lê o backend sem imports relativos sem destino', () => {
    const g = buildImportGraph();
    expect(g.files.length).toBeGreaterThan(100);
    expect(g.edges.filter((e) => !e.to && !e.external)).toEqual([]);
  });
});
