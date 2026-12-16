import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BACKEND_SRC, buildImportGraph } from '../../scripts/import-graph.mjs';
import {
  applicationIsIsolated, checkAll, domainIsPure, formatViolation, infrastructureStaysInModule, langChainOnlyInGateway,
  noEntryPointImports, noModuleCycles, RULE_1, RULE_2, RULE_3, RULE_4, RULE_5, RULE_6,
} from './dependency-rules.js';

describe('regras de dependência do backend', () => {
  const graph = buildImportGraph();
  const failures = (rule: typeof domainIsPure) => rule(graph).map(formatViolation);

  it('regra 1: domínio sem NestJS, pg, sistema de arquivos e outras camadas', () => {
    expect(failures(domainIsPure)).toEqual([]);
  });

  it('regra 2: aplicação sem infraestrutura, apresentação, composição, banco, cli nem raiz', () => {
    expect(failures(applicationIsIsolated)).toEqual([]);
  });

  it('regra 3: infraestrutura não importa a de outro módulo', () => {
    expect(failures(infrastructureStaysInModule)).toEqual([]);
  });

  it('regra 4: módulos e shared não importam cli nem a raiz da aplicação', () => {
    expect(failures(noEntryPointImports)).toEqual([]);
  });

  it('regra 5: grafo de módulos sem ciclos', () => {
    expect(failures(noModuleCycles)).toEqual([]);
  });

  it('regra 6: LangChain só no model-gateway', () => {
    expect(failures(langChainOnlyInGateway)).toEqual([]);
  });
});

describe('violação inserida de propósito numa cópia temporária', () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'architecture-'));
  fs.cpSync(BACKEND_SRC, copy, { recursive: true });
  afterAll(() => fs.rmSync(copy, { recursive: true, force: true }));

  const append = (rel: string, line: string) => fs.appendFileSync(path.join(copy, rel), `\n${line}\n`);

  it('aponta arquivo, import e regra', () => {
    append('shared/domain/value-source.ts', "import { readFileSync } from 'node:fs';");
    append('modules/inventory/domain/entities.ts', "import type { RunInventory } from '../application/run-inventory.use-case.js';");
    append('modules/documents/application/ports.ts', "import type { BaseMessage } from '@langchain/core/messages';");
    append('modules/inventory/application/ports.ts', "import type { SqlExecutor } from '../../../shared/database/database.js';");
    append('modules/project-page/infrastructure/pg-project-source.reader.ts', "import { PgClimateSourceReader } from '../../climate/infrastructure/pg-climate-source.reader.js';");
    append('modules/knowledge-search/infrastructure/pg-passage.search.ts', "import { AppModule } from '../../../app.module.js';");
    append('modules/inventory/application/ports.ts', "import type { ExtractionSummary } from '../../cost-extraction/domain/extraction-summary.js';");
    const found = checkAll(buildImportGraph(copy)).map(formatViolation);
    expect(found).toEqual(expect.arrayContaining([
      `[${RULE_1}] shared/domain/value-source.ts importa "node:fs"`,
      `[${RULE_1}] modules/inventory/domain/entities.ts importa "../application/run-inventory.use-case.js" (modules/inventory/application/run-inventory.use-case.ts)`,
      `[${RULE_2}] modules/inventory/application/ports.ts importa "../../../shared/database/database.js" (shared/database/database.ts)`,
      `[${RULE_3}] modules/project-page/infrastructure/pg-project-source.reader.ts importa "../../climate/infrastructure/pg-climate-source.reader.js" (modules/climate/infrastructure/pg-climate-source.reader.ts)`,
      `[${RULE_4}] modules/knowledge-search/infrastructure/pg-passage.search.ts importa "../../../app.module.js" (app.module.ts)`,
      `[${RULE_5}] modules/inventory/application/ports.ts importa "../../cost-extraction/domain/extraction-summary.js" (modules/cost-extraction/domain/extraction-summary.ts)`,
      `[${RULE_6}] modules/documents/application/ports.ts importa "@langchain/core/messages"`,
    ]));
  });
});
