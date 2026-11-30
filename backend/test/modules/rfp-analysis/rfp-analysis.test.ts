import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalyzeFile } from '../../../src/modules/documents/application/analyze-file.use-case.js';
import { RegisterRootFolder } from '../../../src/modules/inventory/application/register-root-folder.use-case.js';
import { RunInventory } from '../../../src/modules/inventory/application/run-inventory.use-case.js';
import { MODEL_GATEWAY } from '../../../src/modules/model-gateway/application/ports.js';
import { DeliveryComparison } from '../../../src/modules/rfp-analysis/application/delivery-comparison.use-case.js';
import { GenerateRfpAnalysis } from '../../../src/modules/rfp-analysis/application/generate-rfp-analysis.use-case.js';
import { RfpAnalysisQueries } from '../../../src/modules/rfp-analysis/application/rfp-analysis-queries.js';
import { NO_COST_WORKBOOK } from '../../../src/modules/rfp-analysis/domain/requirement.js';
import type { Database } from '../../../src/shared/database/database.js';
import { buildPdf, fakeGateway } from '../../support/documents.js';
import { writeFile } from '../../support/files.js';
import { createTestModule, noDatabase, resetTestDatabase } from '../../support/test-app.js';

const OP = '2026-077 - LT - CLIENTEX - Teste';
const CLIENT = '1 - Documentos do Cliente';

/** Trechos numerados do pedido: "[n] local\nconteúdo". */
function passagesOf(prompt: string): { n: number; text: string }[] {
  return [...prompt.matchAll(/\[(\d+)\] [^\n]*\n([\s\S]*?)(?=\n\n\[\d+\] |$)/g)].map((m) => ({ n: Number(m[1]), text: m[2] }));
}

/** "Modelo" roteirizado: frases com "deverá" viram exigências; frases com "risco", riscos; e um item inventado por lote. */
const gateway = fakeGateway(() => ({ found: false, answer: '', citations: [] }), {
  extract_requirements: ({ prompt }) => {
    const requirements: unknown[] = [{ passage: 1, quote: 'texto que não está no documento', text: 'Exigência inventada', category: 'technical' }];
    const risks: unknown[] = [];
    for (const p of passagesOf(prompt)) {
      for (const s of p.text.split(/(?<=\.)\s+/)) {
        if (/deverá/.test(s)) {
          const category = /multa/.test(s) ? 'commercial' : /prazo/.test(s) ? 'contractual' : /segurança/.test(s) ? 'hse' : 'technical';
          requirements.push({ passage: p.n, quote: s.trim(), text: s.replace(/^Cláusula [\d.]+\.\s*/, '').trim(), category });
        }
        if (/risco/i.test(s)) risks.push({ passage: p.n, quote: s.trim(), text: 'Condições geotécnicas diferentes das sondagens', responsible: 'contractor', limit: /sem limite/.test(s) ? 'Sem limite' : null });
      }
    }
    return { requirements, risks };
  },
  assess_compliance: ({ prompt }) => {
    const items = [...prompt.matchAll(/Exigência (\d+) \([a-z]+\): ([^\n]+)[\s\S]*?Fatos da planilha:\n([\s\S]*?)(?=\n\nExigência |$)/g)].map((m) => {
      const facts = [...m[3].matchAll(/^(F\d+): ([^=]+)=/gm)].map((f) => ({ id: f[1], label: f[2] }));
      if (/arrancamento/.test(m[2])) return { requirement: Number(m[1]), status: 'deviation', justification: 'Planilha considera 20% das torres; exigência é 100%', facts: facts.filter((f) => /arrancamento/i.test(f.label)).map((f) => f.id) };
      if (/prazo/.test(m[2])) return { requirement: Number(m[1]), status: 'complies', justification: 'Cronograma da planilha: 13 meses', facts: [facts[0].id, 'F999'] };
      return { requirement: Number(m[1]), status: 'to_clarify', justification: 'Sem fato na planilha', facts: [] };
    });
    return { items };
  },
  describe_change_effect: ({ prompt }) => ({ items: [...prompt.matchAll(/^\[(\d+)\]/gm)].map((m) => ({ passage: Number(m[1]), effect: `Efeito do trecho ${m[1]}` })) }),
});

describe.skipIf(noDatabase)('análise do RFP', () => {
  let module: TestingModule;
  let db: Database;
  let root: string;
  let out: string;
  let opportunityId: string;
  let generate: GenerateRfpAnalysis;
  let queries: RfpAnalysisQueries;
  let deliveries: DeliveryComparison;

  const generateNow = async (ids?: string[]) => {
    const r = await generate.request(opportunityId, '', ids);
    await db.query(`UPDATE task SET status = 'completed' WHERE id = $1`, [r.taskId]); // o executor roda aqui, sem o trabalhador
    await generate.execute(r.analysisId);
    return r.analysisId;
  };

  beforeAll(async () => {
    await resetTestDatabase();
    out = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-out-'));
    process.env.OUTPUT_DIR = out;
    ({ module, db } = await createTestModule({}, (b) => b.overrideProvider(MODEL_GATEWAY).useValue(gateway)));
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-rfp-'));
    writeFile(root, `${OP}/${CLIENT}/01 - 14.09.2026/Minuta de Contrato EPC R0.pdf`, buildPdf([
      ['Cláusula 5.1. O prazo de execução das obras deverá ser de 20 (vinte) meses.', 'Cláusula 14.3. A multa deverá ser de 0,05% por dia de atraso.'],
      ['Matriz: o risco de condições geotécnicas fica com a contratada, sem limite.'],
    ]));
    writeFile(root, `${OP}/${CLIENT}/01 - 14.09.2026/Especificação Técnica de Fundações.pdf`, buildPdf([
      ['A contratada deverá executar ensaio de arrancamento em 100% das fundações estaiadas.', 'O técnico de segurança deverá acompanhar cada frente de serviço.'],
    ]));
    writeFile(root, `${OP}/${CLIENT}/01 - 14.09.2026/5. PLANTA E PERFIL/Planta e perfil 01.pdf`, buildPdf([['Planta e perfil da LT, folha 1 de 10, escala 1:2000.']]));
    writeFile(root, `${OP}/${CLIENT}/02 - 16.11.2026/Minuta de Contrato EPC R1.pdf`, buildPdf([
      ['Cláusula 5.1. O prazo de execução das obras deverá ser de 18 (dezoito) meses.', 'Cláusula 14.3. A multa deverá ser de 0,1% por dia de atraso.'],
      ['Matriz: o risco de condições geotécnicas fica com a contratada, sem limite.'],
    ]));
    writeFile(root, `${OP}/${CLIENT}/02 - 16.11.2026/Anexo III Cronograma.pdf`, buildPdf([['Marco 1: energização no mês 18 após a ordem de serviço.']]));
    writeFile(root, `${OP}/2 - Estudo de Custo/Calculo LT-CLIENTEX R0.xlsx`, 'planilha');
    const folder = await module.get(RegisterRootFolder).execute(root);
    await module.get(RunInventory).execute(folder.rootFolder.id);
    opportunityId = String((await db.query('SELECT id FROM opportunity WHERE folder = $1', [OP])).rows[0].id);
    const analyze = module.get(AnalyzeFile);
    for (const f of (await db.query<{ id: string }>('SELECT id FROM file ORDER BY id')).rows) await analyze.execute(f.id);

    // Planilha vigente com extração concluída: uma atividade e o cronograma, com as células.
    const costFile = (await db.query(`SELECT id FROM file WHERE name LIKE 'Calculo LT%'`)).rows[0].id;
    await db.query(`INSERT INTO cost_study_selection (opportunity_id, scope, file_id, role) VALUES ($1, '', $2, 'current')`, [opportunityId, costFile]);
    const ex = (await db.query(`INSERT INTO extraction (source, opportunity_id, folder, file_id, file_name, status, finished_at) VALUES ('workbook', $1, $2, $3, 'Calculo LT-CLIENTEX R0.xlsx', 'completed', now()) RETURNING id`, [opportunityId, OP, costFile])).rows[0].id;
    await db.query(`INSERT INTO extraction_activity (extraction_id, line, sheet, sort_order, kind, name, unit, quantity, fields, source) VALUES ($1, 1, 'S1', 1, 'item', 'Ensaio de arrancamento de fundações estaiadas', '% das torres', 20, '{}', '{"quantity":"S1!E88"}')`, [ex]);
    await db.query(`INSERT INTO extraction_schedule (extraction_id, line, sheet, sort_order, section, group_name, subgroup, name, unit, quantity, crews, start_month, end_month, source)
      VALUES ($1, 1, 'CR1', 1, 'Obra', 'Montagem', '', 'Montagem de torres', 'un', 300, 4, 1, 14, '{"quantity":"CR1!J57","endMonth":"CR1!G61"}')`, [ex]);

    generate = module.get(GenerateRfpAnalysis);
    queries = module.get(RfpAnalysisQueries);
    deliveries = module.get(DeliveryComparison);
  }, 120_000);

  afterAll(async () => {
    await module?.close();
    delete process.env.OUTPUT_DIR;
    for (const d of [root, out]) if (d) fs.rmSync(d, { recursive: true, force: true });
  });

  it('seleção padrão: minuta vigente e especificação; desenho, cronograma e revisão anterior fora', async () => {
    const docs = await generate.candidates(opportunityId, '');
    expect(docs.map((d) => [d.name, d.defaultSelected]).sort()).toEqual([
      ['Anexo III Cronograma.pdf', false],
      ['Especificação Técnica de Fundações.pdf', true],
      ['Minuta de Contrato EPC R1.pdf', true],
      ['Planta e perfil 01.pdf', false],
    ]);
  });

  it('matriz com fonte; item sem trecho que o comprove é descartado', async () => {
    await generateNow();
    const r = await queries.latest(opportunityId, '');
    expect(r.analysis).toMatchObject({ status: 'completed', discarded: 2, requirements: 4, risks: 1 });
    const prazo = r.requirements.find((x) => /prazo/.test(x.text))!;
    expect(prazo).toMatchObject({ category: 'contractual', documentName: 'Minuta de Contrato EPC R1.pdf', locator: 'página 1', revision: 'R1' });
    expect(prazo.quote).toBe('O prazo de execução das obras deverá ser de 18 (dezoito) meses.');
    expect(prazo.filePath).toBe(`${CLIENT}/02 - 16.11.2026/Minuta de Contrato EPC R1.pdf`);
    expect(r.requirements.some((x) => x.text === 'Exigência inventada')).toBe(false);
  });

  it('risco da contratada sem limite, com a fonte', async () => {
    const r = await queries.latest(opportunityId, '');
    expect(r.risks[0]).toMatchObject({ responsible: 'contractor', limit: 'Sem limite', documentName: 'Minuta de Contrato EPC R1.pdf', locator: 'página 2' });
    expect(r.summary!.unboundedContractorRisks).toBe(1);
  });

  it('atendimento sugerido com a célula da planilha, pendente de confirmação', async () => {
    const r = await queries.latest(opportunityId, '');
    const ensaio = r.requirements.find((x) => /arrancamento/.test(x.text))!;
    expect(ensaio).toMatchObject({ compliance: 'deviation', complianceOrigin: 'suggested', suggestedCompliance: 'deviation' });
    expect(ensaio.workbookFacts).toEqual([expect.objectContaining({ sheet: 'S1', cell: 'E88', value: '20 % das torres' })]);
    const prazo = r.requirements.find((x) => /prazo/.test(x.text))!;
    // F999 não existe: só o fato real fica.
    expect(prazo.workbookFacts).toEqual([expect.objectContaining({ label: 'Prazo total do cronograma da planilha (meses)', sheet: 'CR1', cell: 'G61' })]);
    expect(r.summary!.pendingConfirmation).toBe(4);
    expect(r.questions.map((q) => q.text).sort()).toEqual(r.requirements.filter((x) => x.compliance === 'to_clarify').map((x) => x.text).sort());
  });

  it('o orçamentista confirma ou troca; a confirmação vale nas próximas gerações', async () => {
    const r = await queries.latest(opportunityId, '');
    const multa = r.requirements.find((x) => /multa/.test(x.text))!;
    const c = await queries.confirm(multa.id, { compliance: 'complies', note: 'Considerado no BDI' });
    expect(c).toMatchObject({ compliance: 'complies', complianceOrigin: 'confirmed', suggestedCompliance: 'to_clarify', note: 'Considerado no BDI' });
    await expect(queries.confirm(multa.id, { compliance: 'talvez' })).rejects.toThrow(/Atendimento inválido/);
    await generateNow();
    const again = await queries.latest(opportunityId, '');
    expect(again.analysis!.id).not.toBe(r.analysis!.id);
    expect(again.requirements.find((x) => /multa/.test(x.text))).toMatchObject({ compliance: 'complies', complianceOrigin: 'confirmed', note: 'Considerado no BDI' });
  });

  it('exportação: arquivo novo na pasta de destino, sem sobrescrever', async () => {
    const r = await queries.latest(opportunityId, '');
    const a = await queries.export(r.analysis!.id);
    const b = await queries.export(r.analysis!.id);
    expect(path.dirname(a.path)).toBe(out);
    expect(b.path).not.toBe(a.path);
    expect(b.path).toMatch(/-2\.xlsx$/);
    expect(fs.readFileSync(a.path).subarray(0, 2).toString()).toBe('PK');
    expect(a).toMatchObject({ requirements: 4, risks: 1 });
  });

  it('remessas e comparação: documento novo e minuta alterada com os trechos antes e depois', async () => {
    expect(await deliveries.deliveries(opportunityId, '')).toEqual([{ date: '2026-09-14', documents: 3 }, { date: '2026-11-16', documents: 2 }]);
    const c = await deliveries.compare(opportunityId, '', '2026-09-14', '2026-11-16');
    expect(c.added.map((d) => d.name)).toEqual(['Anexo III Cronograma.pdf']);
    expect(c.removed).toEqual([]);
    expect(c.changed).toHaveLength(1);
    expect(c.changed[0].before.revision).toBe('R0');
    expect(c.changed[0].after.revision).toBe('R1');
    expect(c.changed[0].passages.map((p) => [p.before, p.after])).toEqual([
      ['Cláusula 5.1. O prazo de execução das obras deverá ser de 20 (vinte) meses.', 'Cláusula 5.1. O prazo de execução das obras deverá ser de 18 (dezoito) meses.'],
      ['Cláusula 14.3. A multa deverá ser de 0,05% por dia de atraso.', 'Cláusula 14.3. A multa deverá ser de 0,1% por dia de atraso.'],
    ]);
    expect(c.changed[0].passages[0]).toMatchObject({ locator: 'página 1', effect: null });
  });

  it('efeito sugerido de cada trecho alterado', async () => {
    const t = await deliveries.requestEffects(opportunityId, '', '2026-09-14', '2026-11-16');
    expect(t.created).toBe(true);
    await deliveries.executeEffects({ opportunityId, scope: '', from: '2026-09-14', to: '2026-11-16' });
    const c = await deliveries.compare(opportunityId, '', '2026-09-14', '2026-11-16');
    expect(c.changed[0].passages.map((p) => p.effect)).toEqual(['Efeito do trecho 1', 'Efeito do trecho 2']);
  });

  it('sem planilha vigente extraída: "A esclarecer" com o motivo; as confirmações continuam', async () => {
    await db.query('DELETE FROM cost_study_selection WHERE opportunity_id = $1', [opportunityId]);
    await generateNow();
    const r = await queries.latest(opportunityId, '');
    expect(r.analysis!.costExtractionId).toBeNull();
    for (const x of r.requirements.filter((y) => y.complianceOrigin === 'suggested')) expect(x).toMatchObject({ compliance: 'to_clarify', justification: NO_COST_WORKBOOK });
    expect(r.requirements.find((x) => /multa/.test(x.text))).toMatchObject({ compliance: 'complies', complianceOrigin: 'confirmed' });
  });

  it('documento fora dos documentos do cliente é recusado', async () => {
    await expect(generate.request(opportunityId, '', ['999999'])).rejects.toThrow(/fora dos documentos do cliente/);
  });
});
