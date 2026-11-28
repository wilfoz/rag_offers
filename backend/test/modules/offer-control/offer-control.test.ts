// Importação do Controle de Ofertas com banco.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpportunityQueries } from '../../../src/modules/inventory/application/opportunity-queries.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { ImportOfferControl } from '../../../src/modules/offer-control/application/import-offer-control.use-case.js';
import { OfferControlQueries } from '../../../src/modules/offer-control/application/offer-control-queries.js';
import type { Database } from '../../../src/shared/database/database.js';
import { buildWorkbook, type SheetFixture } from '../../../../packages/spreadsheets/tests/synthetic-workbook.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const REAL = path.resolve(import.meta.dirname, '..', '..', '..', '..', 'templates', 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx');
const OP = '2026-050 - LT - ENGIE - Asa Branca';

/** Aba PROGRAMACIÓN com seis revisões da 2026-050, um lote de leilão e um código sem pasta. */
function controlWorkbook(extra: SheetFixture = {}): Uint8Array {
  const a: SheetFixture = { A8: 'ANO', B8: 'CODIGO', C8: 'AREA LIDER', D8: 'CLIENTE', E8: 'PROYECTO', F8: 'FECHA DE ENTREGA', I8: 'OBSERVACIÓN', J8: 'STATUS', K8: 'FILTRO' };
  [46122, 46129, 46142, 46148, 46149, 46149].forEach((d, i) => {
    const r = 9 + i;
    Object.assign(a, { [`A${r}`]: 2026, [`B${r}`]: 50, [`C${r}`]: 'LT', [`D${r}`]: 'ENGIE', [`E${r}`]: 'Asa Branca', [`F${r}`]: d,
      [`J${r}`]: i === 5 ? 'PRESENTADA CONTRATADA' : 'PRESENTADA REVISION ANTIGUA', [`K${r}`]: i === 5 ? 1 : 0 });
  });
  a.I10 = 'Não enviamos proposta para o trecho JN2-V2.';
  Object.assign(a, { A15: 'ANO', B15: 'CODIGO' });
  Object.assign(a, { A16: 2026, B16: 102, D16: 'AXIA', E16: 'Leillão 004/2026 - Lote 2 Subestações Linhas de Transmissão', F16: 46300, J16: 'DENEGADA', K16: 1 });
  Object.assign(a, { A17: 2025, B17: 7, D17: 'OUTRO', E17: 'Sem pasta', F17: 46000, J17: 'DESESTIMADA', K17: 1 });
  return buildWorkbook({ 'PROGRAMACIÓN': { ...a, ...extra } });
}

async function setup(templatesDir: string, folders: string[]) {
  await resetTestDatabase();
  const { module, db } = await createTestModule({ TEMPLATES_DIR: templatesDir });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-offer-control-'));
  for (const rel of folders) writeFile(root, rel);
  const reg = await module.get(RegisterRootFolder).execute(root);
  await module.get(RunInventory).execute(reg.rootFolder.id);
  const ops = await module.get(OpportunityQueries).list();
  return { module, db, root, ops };
}

describe.skipIf(noDatabase)('Controle de Ofertas', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let templates: string;
  let importer: ImportOfferControl;
  let queries: OfferControlQueries;
  let opportunityId: string;
  let auctionId: string;

  beforeAll(async () => {
    templates = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-templates-'));
    let ops;
    ({ module, db, root, ops } = await setup(templates, [
      `${OP}/1- Documentos do Cliente/ET.pdf`, '004-2026/4 - Estudo de Custo/Lote 02 (AXIA)/Calculo LT-AXIA.xlsm', '004-2026/4 - Estudo de Custo/Lote 04/Lote 4.xlsm',
    ]));
    importer = module.get(ImportOfferControl);
    queries = module.get(OfferControlQueries);
    opportunityId = ops.find((o) => o.folder === OP)!.id;
    auctionId = ops.find((o) => o.folder === '004-2026')!.id;
  });

  afterAll(async () => {
    await module?.close();
    for (const d of [root, templates]) if (d) fs.rmSync(d, { recursive: true, force: true });
  });

  it('só importa arquivos da pasta de templates ou de uma pasta raiz', async () => {
    await expect(importer.execute()).rejects.toThrow(/Nenhum Controle de Ofertas/);
    const outside = path.join(os.tmpdir(), 'CONTROLE DE OFERTAS - fora.xlsx');
    fs.writeFileSync(outside, controlWorkbook());
    await expect(importer.execute(outside)).rejects.toThrow(/pasta de templates/);
    fs.rmSync(outside);
  });

  it('importa a versão mais recente da pasta, ignora o cabeçalho repetido e não altera o arquivo', async () => {
    const file = path.join(templates, 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx');
    fs.writeFileSync(file, controlWorkbook());
    const before = fs.statSync(file);
    const r = await importer.execute();
    const after = fs.statSync(file);
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);
    expect(r.import).toMatchObject({ fileName: path.basename(file), records: 8, added: 8, updated: 0, missing: 0 });
    expect(r.repeatedHeaders).toEqual([15]);
    const imp = (await db.query('SELECT name_date::text, file_hash FROM offer_control_import')).rows[0];
    expect(imp.name_date).toBe('2026-11-26');
    expect(imp.file_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a oportunidade 2026-050 tem seis revisões em ordem de data; a vigente é a contratada', async () => {
    const s = await queries.forOpportunity(opportunityId);
    expect(s.scopes).toHaveLength(1);
    const e = s.scopes[0];
    expect(e.revisions).toHaveLength(6);
    expect(e.revisions.map((r) => r.deliveryDate)).toEqual(['2026-04-10', '2026-04-17', '2026-04-30', '2026-05-06', '2026-05-07', '2026-05-07']);
    expect(e.revisions[1].notes).toBe('Não enviamos proposta para o trecho JN2-V2.');
    expect(e).toMatchObject({ result: 'won', warning: null, codes: ['2026-50'] });
    expect(e.current).toMatchObject({ status: 'PRESENTADA CONTRATADA', source: expect.stringMatching(/PROGRAMACIÓN!A14$/) });
  });

  it('liga o lote do leilão pelo projeto e pelo cliente; lote sem registro fica marcado', async () => {
    const s = await queries.forOpportunity(auctionId);
    expect(s.scopes.find((e) => e.scope === 'Lote 02 (AXIA)')).toMatchObject({ result: 'lost', codes: ['2026-102'], noRecord: false });
    expect(s.scopes.find((e) => e.scope === 'Lote 04')).toMatchObject({ revisions: [], noRecord: true, result: null });
  });

  it('lista os registros sem oportunidade', async () => {
    expect((await queries.unmatched()).records.map((r) => [r.year, r.codeText])).toEqual([[2025, '7']]);
    expect((await queries.unmatched(2026)).total).toBe(0);
  });

  it('arquivo novo, com outra data no nome: atualiza sem duplicar e marca os que saíram', async () => {
    const file = path.join(templates, 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.12.03.xlsx');
    // Mesma planilha, com a observação da última revisão alterada, uma revisão nova e o código sem pasta removido.
    fs.writeFileSync(file, controlWorkbook({
      I14: 'Contrato assinado', A17: 2026, B17: 50, D17: 'ENGIE', E17: 'Asa Branca', F17: 46200, J17: 'PRESENTADA EN NEGOCIACIÓN', K17: 1,
    }));
    const r = await importer.execute();
    expect(r.import).toMatchObject({ fileName: path.basename(file), records: 8, added: 1, updated: 1, unchanged: 6, missing: 1 });
    expect((await db.query<{ n: number; p: number }>('SELECT count(*)::int AS n, count(*) FILTER (WHERE present)::int AS p FROM offer_control_record')).rows[0]).toEqual({ n: 9, p: 8 });
    const e = (await queries.forOpportunity(opportunityId)).scopes[0];
    expect(e.revisions).toHaveLength(7);
    expect(e).toMatchObject({ result: 'in_progress', warning: expect.stringMatching(/2 revisões marcadas/) });
    expect((await queries.unmatched()).total).toBe(0);
  });
});

describe.skipIf(noDatabase || !fs.existsSync(REAL))('Controle de Ofertas de 26/11/2026', () => {
  let module: TestingModule;
  let root: string;
  afterAll(async () => {
    await module?.close();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it('importa 2.330 registros; a 2026-050 tem seis revisões e a última é PRESENTADA CONTRATADA; os lotes de 004-2026 ligam', async () => {
    let ops;
    ({ module, root, ops } = await setup(path.dirname(REAL), [
      `${OP}/1- Documentos do Cliente/ET.pdf`, '004-2026/4 - Estudo de Custo/Lote 02 (AXIA)/a.xlsm', '004-2026/4 - Estudo de Custo/Lote 02 (ARGO)/a.xlsm',
      '004-2026/4 - Estudo de Custo/Lote 02 (ALUPAR)/a.xlsm', '004-2026/4 - Estudo de Custo/Lote 04/a.xlsm', '004-2026/4 - Estudo de Custo/Lote 07/a.xlsm',
    ]));
    const importer = module.get(ImportOfferControl);
    const queries = module.get(OfferControlQueries);
    const before = fs.statSync(REAL);
    const r = await importer.execute(REAL);
    const after = fs.statSync(REAL);
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);
    expect(r.import).toMatchObject({ records: 2330, added: 2330 });
    expect(r.repeatedHeaders).toEqual([13]);
    // Reimportar o mesmo arquivo não muda nada.
    expect((await importer.execute(REAL)).import).toMatchObject({ records: 2330, added: 0, updated: 0, unchanged: 2330, missing: 0 });

    const engie = (await queries.forOpportunity(ops.find((o) => o.folder === OP)!.id)).scopes[0];
    expect(engie.revisions).toHaveLength(6);
    expect(engie.revisions[5].status).toBe('PRESENTADA CONTRATADA');
    expect(engie).toMatchObject({ result: 'won', warning: null });
    const auction = await queries.forOpportunity(ops.find((o) => o.folder === '004-2026')!.id);
    expect(Object.fromEntries(auction.scopes.map((e) => [e.scope, [e.codes.join(','), e.result]]))).toEqual({
      'Lote 02 (ALUPAR)': ['2026-122', 'lost'],
      'Lote 02 (ARGO)': ['2026-91', 'lost'],
      'Lote 02 (AXIA)': ['2026-102', 'lost'],
      'Lote 04': ['2026-110', 'won'],
      'Lote 07': ['2026-111', 'lost'],
    });
  }, 60000);
});
