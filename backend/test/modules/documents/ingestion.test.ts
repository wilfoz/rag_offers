import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalyzeFile } from '../../../src/modules/documents/application/analyze-file.use-case.js';
import { Reindex } from '../../../src/modules/documents/application/reindex.use-case.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { AskQuestion, NOT_FOUND_MESSAGE } from '../../../src/modules/knowledge-search/application/ask-question.use-case.js';
import { MODEL_GATEWAY } from '../../../src/modules/model-gateway/application/ports.js';
import type { Database } from '../../../src/shared/database/database.js';
import { ConflictError } from '../../../src/shared/errors/application-errors.js';
import { buildDocx, buildKmz, buildPdf, buildZip, fakeGateway } from '../../support/documents.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const OTHER = '2026-061 - LT - CELEO - Teste';

const TR = buildPdf([
  ['TERMO DE REFERÊNCIA', 'Contratação da construção da LT 500 kV Asa Branca.'],
  ['CLÁUSULA 5 - PRAZO', 'O prazo de execução das obras é de 18 (dezoito) meses, contados da Ordem de Serviço.'],
]);
const PT_R0 = buildPdf([['PROPOSTA TÉCNICA R0', 'Mobilização em 60 dias e montagem de 420 torres.']]);
const PT_R2 = buildPdf([['PROPOSTA TÉCNICA R2', 'Mobilização em 45 dias e montagem de 432 torres.']]);
const SCANNED = buildPdf([[]]);
const FICHA = buildDocx([
  { heading: 'Ficha técnica de fundaciones' },
  { text: 'El plazo de garantía de las fundaciones será de 24 meses según la cláusula 12 del contrato.' },
  { heading: 'Suministro' },
  { text: 'Los cables de guarda serán suministrados por el cliente.' },
]);
const KML = `<kml><Document><name>LT Asa Branca</name>
  <Placemark><name>Eixo da LT</name><LineString><coordinates>-47,-15 -47,-15.5 -47,-16</coordinates></LineString></Placemark>
</Document></kml>`;

const passageWith = (passages: { number: number; text: string }[], needle: string) => passages.find((p) => p.text.includes(needle));

describe.skipIf(noDatabase)('ingestão de documentos e consulta', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let analyze: AnalyzeFile;
  let ask: AskQuestion;
  let opportunityId: string;
  const before = new Map<string, { hash: string; mtime: number }>();
  const gateway = fakeGateway((question, passages) => {
    if (/prazo de execu/i.test(question)) {
      const p = passageWith(passages, '18 (dezoito) meses');
      return p ? { found: true, answer: 'O prazo de execução é de 18 meses [' + p.number + '].', citations: [{ passage: p.number, quote: 'O prazo de execução das obras é de 18 (dezoito) meses' }] } : { found: false, answer: '', citations: [] };
    }
    if (/garantia/i.test(question)) {
      const p = passageWith(passages, 'garantía');
      return p ? { found: true, answer: 'A garantia das fundações é de 24 meses [' + p.number + '].', citations: [{ passage: p.number, quote: 'El plazo de garantía de las fundaciones será de 24 meses' }] } : { found: false, answer: '', citations: [] };
    }
    // Pergunta de preço: o "modelo" tenta responder com citação inventada, que a conferência descarta.
    return { found: true, answer: 'O preço é R$ 120 milhões [1].', citations: [{ passage: 1, quote: 'preço global de R$ 120 milhões' }] };
  });

  const files = async () => (await db.query<{ id: string; path: string }>('SELECT a.id, a.path FROM file a ORDER BY a.id')).rows;
  const doc = async (name: string, member = '') => (await db.query('SELECT * FROM document WHERE name = $1 AND member_path = $2 ORDER BY id', [name, member])).rows;

  beforeAll(async () => {
    await resetTestDatabase();
    ({ module, db } = await createTestModule({}, (b) => b.overrideProvider(MODEL_GATEWAY).useValue(gateway)));
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-docs-'));
    writeFile(root, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/Termo de Referência.pdf`, TR);
    writeFile(root, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/Ficha técnica.docx`, FICHA);
    writeFile(root, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/Planta digitalizada.pdf`, SCANNED);
    writeFile(root, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/foto.jpg`, 500);
    writeFile(root, `${OP}/4 - Documentos da Proposta/4.1 - 10.04.2026 R0/2026-050-LT-ENGIE-PT-R0.pdf`, PT_R0);
    writeFile(root, `${OP}/4 - Documentos da Proposta/4.2 - 03.06.2026 R2/2026-050-LT-ENGIE-PT-R2.pdf`, PT_R2);
    writeFile(root, `${OP}/5 - Proposta Entregue/03.06.2026/2026-050-LT-ENGIE-PT-R2.pdf`, PT_R2);
    writeFile(root, `${OP}/7 - Contrato/Minuta de Contrato.zip`, buildZip({
      'Minuta/Minuta do contrato.txt': 'CONTRATO DE EMPREITADA. A multa por atraso é de 0,1% ao dia, limitada a 10% do valor do contrato.',
      'Minuta/Anexo I.pdf': buildPdf([['ANEXO I - CRONOGRAMA', 'Energização prevista para o mês 18.']]),
      'Minuta/imagem.png': 'png',
    }));
    writeFile(root, `${OP}/2 - Estudo de Custo/2.2 - Projetos e Croquis/LT Asa Branca.kmz`, buildKmz(KML));
    writeFile(root, `${OTHER}/1 - Documentos do Cliente/TR Celeo.pdf`, buildPdf([['O prazo de execução das obras é de 30 meses.']]));
    for (const f of fs.readdirSync(root, { recursive: true }) as string[]) {
      const p = path.join(root, f);
      if (fs.statSync(p).isFile()) before.set(p, { hash: createHash('sha256').update(fs.readFileSync(p)).digest('hex'), mtime: fs.statSync(p).mtimeMs });
    }
    const folder = await module.get(RegisterRootFolder).execute(root);
    await module.get(RunInventory).execute(folder.rootFolder.id);
    await db.query(`UPDATE opportunity SET client = 'CELEO' WHERE folder = $1`, [OTHER]);
    opportunityId = String((await db.query('SELECT id FROM opportunity WHERE folder = $1', [OP])).rows[0].id);
    analyze = module.get(AnalyzeFile);
    ask = module.get(AskQuestion);
    for (const f of await files()) await analyze.execute(f.id);
  }, 120_000);

  afterAll(async () => {
    await module?.close();
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it('classifica pela seção e pelo nome: Termo de Referência é do cliente', async () => {
    const [tr] = await doc('Termo de Referência.pdf');
    expect(tr).toMatchObject({ kind: 'client', subtype: 'terms_of_reference', classified_by: 'rule', text_status: 'text', pages: 2, language: 'pt' });
    const chunks = (await db.query('SELECT page, locator, embedding_model, embedding_dim FROM document_chunk WHERE document_id = $1 ORDER BY position', [tr.id])).rows;
    expect(chunks.map((c) => c.locator)).toEqual(['página 1', 'página 2']);
    expect(chunks.every((c) => c.embedding_model === 'fake-embedding' && c.embedding_dim === 1536)).toBe(true);
  });

  it('DOCX em espanhol com as seções pelos títulos', async () => {
    const [ficha] = await doc('Ficha técnica.docx');
    expect(ficha).toMatchObject({ kind: 'client', language: 'es', text_status: 'text' });
    const locators = (await db.query('SELECT locator FROM document_chunk WHERE document_id = $1 ORDER BY position', [ficha.id])).rows.map((r) => r.locator);
    expect(locators).toEqual(['seção "Ficha técnica de fundaciones"', 'seção "Suministro"']);
  });

  it('PDF digitalizado: reconhece o texto ou registra o arquivo como sem texto', async () => {
    const [scan] = await doc('Planta digitalizada.pdf');
    expect(['no_text', 'ocr']).toContain(scan.text_status);
    if (scan.text_status === 'no_text') expect(scan.status_detail).toMatch(/sem texto/);
  });

  it('imagem solta fica fora, com o motivo, e o arquivo conta como analisado', async () => {
    const [foto] = await doc('foto.jpg');
    expect(foto).toMatchObject({ text_status: 'skipped', status_detail: 'imagem solta fora da análise', chunk_count: 0 });
    expect((await db.query(`SELECT count(*)::int AS n FROM file WHERE analysis_status = 'pending'`)).rows[0].n).toBe(0);
  });

  it('duas revisões da Proposta Técnica: a R2 é a vigente e a R0 continua consultável', async () => {
    const [r0] = await doc('2026-050-LT-ENGIE-PT-R0.pdf');
    const r2 = await doc('2026-050-LT-ENGIE-PT-R2.pdf');
    expect(r0).toMatchObject({ revision: 'R0', is_current: false });
    expect(r0.chunk_count).toBeGreaterThan(0);
    expect(r2.every((d) => d.is_current)).toBe(true);
  });

  it('mesmo PDF em Documentos da Proposta e Proposta Entregue: gravado uma vez e marcado como entregue', async () => {
    const r2 = await doc('2026-050-LT-ENGIE-PT-R2.pdf');
    const delivered = r2.find((d) => d.section === 'Proposta Entregue')!;
    const copy = r2.find((d) => d.section === 'Documentos da Proposta')!;
    expect(delivered).toMatchObject({ delivered: true, duplicate_of: null, text_status: 'text' });
    expect(delivered.chunk_count).toBeGreaterThan(0);
    expect(copy).toMatchObject({ duplicate_of: delivered.id, chunk_count: 0 });
    expect((await db.query('SELECT count(*)::int AS n FROM document_chunk WHERE document_id = $1', [copy.id])).rows[0].n).toBe(0);
  });

  it('ZIP: os arquivos internos são documentos da mesma remessa', async () => {
    const [zip] = await doc('Minuta de Contrato.zip');
    expect(zip).toMatchObject({ kind: 'contract', text_status: 'skipped' });
    expect(zip.status_detail).toMatch(/ZIP com 3 arquivo/);
    const children = (await db.query('SELECT name, member_path, kind, text_status, chunk_count FROM document WHERE parent_id = $1', [zip.id])).rows.sort((a, b) => (a.member_path < b.member_path ? -1 : 1));
    expect(children.map((c) => [c.member_path, c.kind, c.text_status])).toEqual([
      ['Minuta/Anexo I.pdf', 'contract', 'text'],
      ['Minuta/Minuta do contrato.txt', 'contract', 'text'],
      ['Minuta/imagem.png', 'contract', 'skipped'],
    ]);
  });

  it('KMZ: traçado e extensão pelas coordenadas', async () => {
    const [kmz] = await doc('LT Asa Branca.kmz');
    expect(kmz.route.axis.name).toBe('Eixo da LT');
    expect(kmz.route.axis.lengthKm).toBeCloseTo(111.19, 1);
    const [chunk] = (await db.query('SELECT content FROM document_chunk WHERE document_id = $1', [kmz.id])).rows;
    expect(chunk.content).toMatch(/extensão 111,2 km/);
  });

  it('pergunta sobre prazo: resposta com citação do arquivo, página e revisão', async () => {
    const r = await ask.execute({ question: 'Qual o prazo de execução das obras?', filters: { opportunityIds: [opportunityId] } });
    expect(r.found).toBe(true);
    expect(r.answer).toBe('O prazo de execução é de 18 meses [1].');
    expect(r.citations).toHaveLength(1);
    expect(r.citations[0]).toMatchObject({ documentName: 'Termo de Referência.pdf', locator: 'página 2', page: 2, kind: 'client', opportunityId });
    expect(r.citations[0].filePath).toBe('1- Documentos do Cliente/01 - 25.03.2026/Termo de Referência.pdf');
  });

  it('fonte em espanhol: resposta em português com o trecho original', async () => {
    const r = await ask.execute({ question: 'Qual a garantia das fundações?', filters: { opportunityIds: [opportunityId] } });
    expect(r.found).toBe(true);
    expect(r.citations[0]).toMatchObject({ quote: 'El plazo de garantía de las fundaciones será de 24 meses', language: 'es' });
    const t = await ask.translate(r.id, 'es');
    expect(t.text).toBe('ES: A garantia das fundações é de 24 meses [1].');
  });

  it('preço que não consta: informação não encontrada, sem estimativa', async () => {
    const r = await ask.execute({ question: 'Qual o preço global da proposta?', filters: { opportunityIds: [opportunityId] } });
    expect(r).toMatchObject({ found: false, answer: '', citations: [], message: NOT_FOUND_MESSAGE });
    expect(r.rejected).toBe(1);
  });

  it('filtro por cliente: só documentos das oportunidades desse cliente', async () => {
    const r = await ask.execute({ question: 'Qual o prazo de execução das obras?', filters: { clients: ['celeo'] } });
    // O único trecho com "prazo de execução" do cliente CELEO não tem os 18 meses: nada do outro cliente entra.
    expect(r.found).toBe(false);
    const any = await ask.execute({ question: 'Qual o prazo de execução das obras?', filters: {} });
    expect(any.found).toBe(true);
  });

  it('revisões anteriores entram só quando pedidas', async () => {
    const search = (module.get(AskQuestion) as unknown as { search: { search: Function } }).search;
    const v = (await gateway.embed(['Mobilização em 60 dias e montagem de 420 torres'], 'query')).vectors[0];
    const base = { opportunityIds: [opportunityId], clients: [], kinds: ['proposal'], voltagesKv: [], from: null, to: null };
    const current = await search.search(v, 'fake-embedding', { ...base, currentOnly: true }, 12);
    const all = await search.search(v, 'fake-embedding', { ...base, currentOnly: false }, 12);
    expect(current.some((p: { revision: string }) => p.revision === 'R0')).toBe(false);
    expect(all.some((p: { revision: string }) => p.revision === 'R0')).toBe(true);
  });

  it('índice de outro modelo: a busca fica bloqueada até a reindexação', async () => {
    await db.query(`UPDATE embedding_index SET model = 'outro-modelo'`);
    await expect(ask.execute({ question: 'Qual o prazo de execução?', filters: {} })).rejects.toBeInstanceOf(ConflictError);
    const outcome = await module.get(Reindex).execute();
    expect(outcome).toMatchObject({ blocked: null, cleared: 0 });
    expect((await db.query('SELECT model, status FROM embedding_index')).rows[0]).toEqual({ model: 'fake-embedding', status: 'ready' });
    await expect(ask.execute({ question: 'Qual o prazo de execução?', filters: { opportunityIds: [opportunityId] } })).resolves.toMatchObject({ found: true });
  });

  it('nenhum arquivo original foi alterado pela ingestão', () => {
    for (const [p, v] of before) {
      expect(createHash('sha256').update(fs.readFileSync(p)).digest('hex')).toBe(v.hash);
      expect(fs.statSync(p).mtimeMs).toBe(v.mtime);
    }
  });
});
