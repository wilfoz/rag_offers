// Importação do Controle de Ofertas com banco (add-offer-control-import, tarefas 1.2, 2.1 e 3.1 a 3.3).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/db.js';
import { ControleService } from '../src/controle/controle.service.js';
import { Fila } from '../src/fila/fila.js';
import { InventarioService } from '../src/inventario/inventario.service.js';
import { OportunidadesService } from '../src/inventario/oportunidades.service.js';
import { PastasService } from '../src/inventario/pastas.service.js';
import { montarPlanilha, type AbaTeste } from '../../packages/planilhas/tests/planilha-sintetica.js';
import { bancoLimpo, semBanco } from './banco.js';

const REAL = path.resolve(import.meta.dirname, '..', '..', 'templates', 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx');
const OP = '2026-050 - LT - ENGIE - Asa Branca';

function escrever(raiz: string, rel: string, conteudo: string | Uint8Array = 'x') {
  const p = path.join(raiz, ...rel.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, conteudo);
}

/** Aba PROGRAMACIÓN com seis revisões da 2026-050, um lote de leilão e um código sem pasta. */
function controle(extra: AbaTeste = {}): Uint8Array {
  const a: AbaTeste = {
    A8: 'ANO', B8: 'CODIGO', C8: 'AREA LIDER', D8: 'CLIENTE', E8: 'PROYECTO', F8: 'FECHA DE ENTREGA', I8: 'OBSERVACIÓN', J8: 'STATUS', K8: 'FILTRO',
  };
  const datas = [46122, 46129, 46142, 46148, 46149, 46149];
  datas.forEach((d, i) => {
    const r = 9 + i;
    Object.assign(a, { [`A${r}`]: 2026, [`B${r}`]: 50, [`C${r}`]: 'LT', [`D${r}`]: 'ENGIE', [`E${r}`]: 'Asa Branca', [`F${r}`]: d,
      [`J${r}`]: i === 5 ? 'PRESENTADA CONTRATADA' : 'PRESENTADA REVISION ANTIGUA', [`K${r}`]: i === 5 ? 1 : 0 });
  });
  a.I10 = 'Não enviamos proposta para o trecho JN2-V2.';
  Object.assign(a, { A15: 'ANO', B15: 'CODIGO' });
  Object.assign(a, { A16: 2026, B16: 102, D16: 'AXIA', E16: 'Leillão 004/2026 - Lote 2 Subestações Linhas de Transmissão', F16: 46300, J16: 'DENEGADA', K16: 1 });
  Object.assign(a, { A17: 2025, B17: 7, D17: 'OUTRO', E17: 'Sem pasta', F17: 46000, J17: 'DESESTIMADA', K17: 1 });
  return montarPlanilha({ 'PROGRAMACIÓN': { ...a, ...extra } });
}

describe.skipIf(semBanco)('Controle de Ofertas', () => {
  let db: Db;
  let raiz: string;
  let templates: string;
  let controleSvc: ControleService;
  let opId: string;
  let leilaoId: string;

  beforeAll(async () => {
    db = await bancoLimpo();
    const fila = new Fila(db, { prazoTarefaMin: 30 });
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-controle-'));
    templates = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-templates-'));
    escrever(raiz, `${OP}/1- Documentos do Cliente/ET.pdf`);
    escrever(raiz, '004-2026/4 - Estudo de Custo/Lote 02 (AXIA)/Calculo LT-AXIA.xlsm');
    escrever(raiz, '004-2026/4 - Estudo de Custo/Lote 04/Lote 4.xlsm');
    const p = await new PastasService(db, fila).registrar(raiz);
    await new InventarioService(db, fila).executar(p.pasta.id);
    const oportunidades = new OportunidadesService(db);
    controleSvc = new ControleService(db, oportunidades, { pastaTemplates: templates });
    const ops = await oportunidades.listar();
    opId = ops.find((o) => o.pasta === OP)!.id;
    leilaoId = ops.find((o) => o.pasta === '004-2026')!.id;
  });

  afterAll(async () => {
    await db?.onModuleDestroy();
    for (const d of [raiz, templates]) if (d) fs.rmSync(d, { recursive: true, force: true });
  });

  it('só importa arquivos da pasta de templates ou de uma pasta raiz', async () => {
    await expect(controleSvc.importar()).rejects.toThrow(/Nenhum Controle de Ofertas/);
    const fora = path.join(os.tmpdir(), 'CONTROLE DE OFERTAS - fora.xlsx');
    fs.writeFileSync(fora, controle());
    await expect(controleSvc.importar(fora)).rejects.toThrow(/pasta de templates/);
    fs.rmSync(fora);
  });

  it('importa a versão mais recente da pasta, ignora o cabeçalho repetido e não altera o arquivo', async () => {
    const arq = path.join(templates, 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.11.26.xlsx');
    fs.writeFileSync(arq, controle());
    const antes = fs.statSync(arq);
    const r = await controleSvc.importar();
    const depois = fs.statSync(arq);
    expect([depois.size, depois.mtimeMs]).toEqual([antes.size, antes.mtimeMs]);
    expect(r.importacao).toMatchObject({ arquivo: path.basename(arq), registros: 8, novos: 8, atualizados: 0, ausentes: 0 });
    expect(r.cabecalhosRepetidos).toEqual([15]);
    const imp = (await db.query('SELECT data_no_nome::text, arquivo_hash FROM controle_importacao')).rows[0];
    expect(imp.data_no_nome).toBe('2026-11-26');
    expect(imp.arquivo_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a oportunidade 2026-050 tem seis revisões em ordem de data; a vigente é a contratada', async () => {
    const s = await controleSvc.situacao(opId);
    expect(s.escopos).toHaveLength(1);
    const e = s.escopos[0];
    expect(e.revisoes).toHaveLength(6);
    expect(e.revisoes.map((r) => r.data_entrega)).toEqual(['2026-04-10', '2026-04-17', '2026-04-30', '2026-05-06', '2026-05-07', '2026-05-07']);
    expect(e.revisoes[1].observacao).toBe('Não enviamos proposta para o trecho JN2-V2.');
    expect(e).toMatchObject({ resultado: 'ganha', aviso: null, codigos: ['2026-50'] });
    expect(e.vigente).toMatchObject({ situacao: 'PRESENTADA CONTRATADA', origem: expect.stringMatching(/PROGRAMACIÓN!A14$/) });
  });

  it('liga o lote do leilão pelo projeto e pelo cliente; lote sem registro fica marcado', async () => {
    const s = await controleSvc.situacao(leilaoId);
    const axia = s.escopos.find((e) => e.escopo === 'Lote 02 (AXIA)')!;
    expect(axia).toMatchObject({ resultado: 'perdida', codigos: ['2026-102'], sem_registro: false });
    expect(s.escopos.find((e) => e.escopo === 'Lote 04')).toMatchObject({ revisoes: [], sem_registro: true, resultado: null });
  });

  it('lista os registros sem oportunidade', async () => {
    const s = await controleSvc.semOportunidade();
    expect(s.registros.map((r) => [r.ano, r.codigo_texto])).toEqual([[2025, '7']]);
    expect((await controleSvc.semOportunidade(2026)).total).toBe(0);
  });

  it('arquivo novo, com outra data no nome: atualiza sem duplicar e marca os que saíram', async () => {
    const arq = path.join(templates, 'FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - 2026.12.03.xlsx');
    // Mesma planilha, com a observação da última revisão alterada, uma revisão nova e o código sem pasta removido.
    fs.writeFileSync(arq, controle({
      I14: 'Contrato assinado', A17: 2026, B17: 50, D17: 'ENGIE', E17: 'Asa Branca', F17: 46200, J17: 'PRESENTADA EN NEGOCIACIÓN', K17: 1,
    }));
    const r = await controleSvc.importar();
    expect(r.importacao).toMatchObject({ arquivo: path.basename(arq), registros: 8, novos: 1, atualizados: 1, inalterados: 6, ausentes: 1 });
    const n = (await db.query<{ n: number; p: number }>('SELECT count(*)::int AS n, count(*) FILTER (WHERE presente)::int AS p FROM controle_registro')).rows[0];
    expect(n).toEqual({ n: 9, p: 8 });
    const e = (await controleSvc.situacao(opId)).escopos[0];
    expect(e.revisoes).toHaveLength(7);
    expect(e).toMatchObject({ resultado: 'em_andamento', aviso: expect.stringMatching(/2 revisões marcadas/) });
    expect((await controleSvc.semOportunidade()).total).toBe(0);
  });
});

describe.skipIf(semBanco || !fs.existsSync(REAL))('Controle de Ofertas de 26/11/2026', () => {
  let db: Db;
  afterAll(async () => { await db?.onModuleDestroy(); });

  it('importa 2.330 registros; a 2026-050 tem seis revisões e a última é PRESENTADA CONTRATADA; os lotes de 004-2026 ligam', async () => {
    db = await bancoLimpo();
    const fila = new Fila(db, { prazoTarefaMin: 30 });
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-controle-real-'));
    for (const rel of [`${OP}/1- Documentos do Cliente/ET.pdf`, '004-2026/4 - Estudo de Custo/Lote 02 (AXIA)/a.xlsm', '004-2026/4 - Estudo de Custo/Lote 02 (ARGO)/a.xlsm',
      '004-2026/4 - Estudo de Custo/Lote 02 (ALUPAR)/a.xlsm', '004-2026/4 - Estudo de Custo/Lote 04/a.xlsm', '004-2026/4 - Estudo de Custo/Lote 07/a.xlsm']) escrever(raiz, rel);
    const p = await new PastasService(db, fila).registrar(raiz);
    await new InventarioService(db, fila).executar(p.pasta.id);
    const oportunidades = new OportunidadesService(db);
    const svc = new ControleService(db, oportunidades, { pastaTemplates: path.dirname(REAL) });
    const antes = fs.statSync(REAL);
    const r = await svc.importar(REAL);
    const depois = fs.statSync(REAL);
    expect([depois.size, depois.mtimeMs]).toEqual([antes.size, antes.mtimeMs]);
    expect(r.importacao).toMatchObject({ registros: 2330, novos: 2330 });
    expect(r.cabecalhosRepetidos).toEqual([13]);
    // Reimportar o mesmo arquivo não muda nada.
    expect((await svc.importar(REAL)).importacao).toMatchObject({ registros: 2330, novos: 0, atualizados: 0, inalterados: 2330, ausentes: 0 });

    const ops = await oportunidades.listar();
    const engie = (await svc.situacao(ops.find((o) => o.pasta === OP)!.id)).escopos[0];
    expect(engie.revisoes).toHaveLength(6);
    expect(engie.revisoes[5].situacao).toBe('PRESENTADA CONTRATADA');
    expect(engie).toMatchObject({ resultado: 'ganha', aviso: null });
    const leilao = await svc.situacao(ops.find((o) => o.pasta === '004-2026')!.id);
    const porLote = Object.fromEntries(leilao.escopos.map((e) => [e.escopo, [e.codigos.join(','), e.resultado]]));
    expect(porLote).toEqual({
      'Lote 02 (ALUPAR)': ['2026-122', 'perdida'],
      'Lote 02 (ARGO)': ['2026-91', 'perdida'],
      'Lote 02 (AXIA)': ['2026-102', 'perdida'],
      'Lote 04': ['2026-110', 'ganha'],
      'Lote 07': ['2026-111', 'perdida'],
    });
    fs.rmSync(raiz, { recursive: true, force: true });
  }, 60000);
});
