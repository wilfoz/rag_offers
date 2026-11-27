import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/db.js';
import { Fila } from '../src/fila/fila.js';
import { InventarioService } from '../src/inventario/inventario.service.js';
import { OportunidadesService } from '../src/inventario/oportunidades.service.js';
import { PastasService } from '../src/inventario/pastas.service.js';
import { TAREFA_ANALISE } from '../src/inventario/tipos-tarefa.js';
import { bancoLimpo, semBanco } from './banco.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const LEILAO = '004-2026';

function escrever(raiz: string, rel: string, conteudo: string | number, mtime?: Date) {
  const p = path.join(raiz, ...rel.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, typeof conteudo === 'number' ? Buffer.alloc(conteudo, 1) : conteudo);
  if (mtime) fs.utimesSync(p, mtime, mtime);
}

describe.skipIf(semBanco)('inventário', () => {
  let db: Db;
  let raiz: string;
  let inventario: InventarioService;
  let pastas: PastasService;
  let oportunidades: OportunidadesService;
  let pastaId: string;
  const t0 = new Date('2026-05-01T12:00:00Z');

  const arquivo = async (caminho: string) =>
    (await db.query('SELECT * FROM arquivo WHERE caminho = $1', [caminho])).rows[0];
  const analisesPendentes = async () =>
    Number((await db.query(`SELECT count(*) FROM tarefa WHERE tipo = $1 AND situacao = 'pendente'`, [TAREFA_ANALISE])).rows[0].count);

  beforeAll(async () => {
    db = await bancoLimpo();
    const fila = new Fila(db, { prazoTarefaMin: 30 });
    inventario = new InventarioService(db, fila);
    pastas = new PastasService(db, fila);
    oportunidades = new OportunidadesService(db);
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-inventario-'));
    escrever(raiz, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/ET.pdf`, 'especificacao', t0);
    escrever(raiz, `${OP}/1- Documentos do Cliente/01 - 25.03.2026/Perfil.dwg`, 'dwg', t0);
    escrever(raiz, `${OP}/1- Documentos do Cliente/Planilha.gsheet`, '{"url":"x"}', t0);
    escrever(raiz, `${OP}/1- Documentos do Cliente/desktop.ini`, '[x]', t0);
    escrever(raiz, `${OP}/5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf`, 'pt r1', t0);
    escrever(raiz, `${OP}/2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm`, 'r1', t0);
    escrever(raiz, `${OP}/2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.xlsm`, 'r2', t0);
    escrever(raiz, `${OP}/2 - Estudo de Custo/2.1 - Planilha Custo/Plano de Ataque.xlsx`, 'pequeno', t0);
    escrever(raiz, `${LEILAO}/4 - Estudo de Custo/Lote 04/Lote 4 (V08d) - CIERRE.xlsm`, 16_000_000, t0);
    escrever(raiz, `${LEILAO}/4 - Estudo de Custo/Lote 04/Lote 4 (V08d) - SIN ANTICIPO.xlsm`, 16_000_000, t0);
    escrever(raiz, `${LEILAO}/4 - Estudo de Custo/Lote 02 (AXIA)/Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm`, 'axia', t0);
    escrever(raiz, 'solto.txt', 'arquivo na raiz não é oportunidade', t0);
  });

  afterAll(async () => {
    await db?.onModuleDestroy();
    if (raiz) fs.rmSync(raiz, { recursive: true, force: true });
  });

  it('recusa pasta inexistente e informa o motivo', async () => {
    await expect(pastas.registrar(path.join(raiz, 'nao-existe'))).rejects.toThrow(/não existe/);
    await expect(pastas.registrar(path.join(raiz, 'solto.txt'))).rejects.toThrow(/não uma pasta/);
    await expect(pastas.registrar('relativo/pasta')).rejects.toThrow(/não é absoluto/);
  });

  it('registra a pasta válida e põe o inventário na fila', async () => {
    const r = await pastas.registrar(raiz);
    pastaId = r.pasta.id;
    expect(r.tarefa).toMatchObject({ tipo: 'inventariar_pasta', situacao: 'pendente' });
    expect((await pastas.registrar(raiz)).jaRegistrada).toBe(true);
  });

  it('primeiro inventário: oportunidades, arquivos e encaminhamento', async () => {
    const r = await inventario.executar(pastaId);
    expect(r).toMatchObject({ oportunidades: 2, arquivos: 10, novos: 10, alterados: 0, removidos: 0, foraDaAnalise: 1, apenasNuvem: 1 });
    expect(r.encaminhados).toBe(8); // 10 menos o DWG e o atalho do Google Drive
    expect(await analisesPendentes()).toBe(8);

    const ops = await oportunidades.listar();
    expect(ops.map((o) => [o.codigo, o.categoria, o.tipo, o.cliente, o.empreendimento])).toEqual([
      ['004-2026', 'estudo_leilao', null, null, null],
      ['2026-050', 'proposta', 'LT', 'ENGIE', 'Asa Branca'],
    ]);
    expect(ops[1]).toMatchObject({ arquivos: 7, fora_da_analise: 1, apenas_nuvem: 1, situacao_analise: 'nao_analisada', versoes_custo: 2 });
    expect(ops[0]).toMatchObject({ arquivos: 3, versoes_custo: 3 });

    expect(await arquivo('5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf')).toMatchObject({
      secao: 'Proposta Entregue', revisao: 'R1', estado: 'novo', situacao: 'a_analisar',
    });
    expect((await arquivo('5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf')).remessa_data.toISOString().slice(0, 10)).toBe('2026-06-03');
    expect(await arquivo('1- Documentos do Cliente/01 - 25.03.2026/Perfil.dwg')).toMatchObject({ situacao: 'fora_da_analise' });
    expect(await arquivo('1- Documentos do Cliente/desktop.ini')).toBeUndefined();
  });

  it('repetir o inventário sem mudanças não encaminha nada', async () => {
    const r = await inventario.executar(pastaId);
    expect(r).toMatchObject({ novos: 0, alterados: 0, removidos: 0, inalterados: 10, encaminhados: 0 });
    expect(await analisesPendentes()).toBe(8);
    const estados = (await db.query(`SELECT DISTINCT estado FROM arquivo`)).rows.map((x) => x.estado);
    expect(estados).toEqual(['inalterado']);
  });

  it('arquivo alterado é marcado e mantém o registro da análise anterior', async () => {
    const pt = '5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf';
    const a = await arquivo(pt);
    // Simula a análise feita por uma mudança futura.
    await db.query(`UPDATE tarefa SET situacao = 'concluida' WHERE chave = $1`, [`analise:arquivo:${a.id}`]);
    await db.query(
      `UPDATE arquivo SET situacao = 'analisado', analisado_em = now(), analisado_tamanho = tamanho, analisado_modificado_em = modificado_em WHERE id = $1`,
      [a.id],
    );
    escrever(raiz, `${OP}/${pt}`, 'pt r1 com alteração', new Date('2026-06-10T12:00:00Z'));
    const r = await inventario.executar(pastaId);
    expect(r).toMatchObject({ novos: 0, alterados: 1, removidos: 0, encaminhados: 1 });
    const depois = await arquivo(pt);
    expect(depois).toMatchObject({ estado: 'alterado', situacao: 'a_analisar', analisado_tamanho: a.tamanho });
    expect(depois.analisado_em).not.toBeNull();
    expect(depois.hash).toMatch(/^[0-9a-f]{64}$/);
    const ev = (await db.query(`SELECT * FROM arquivo_evento WHERE arquivo_id = $1 AND estado = 'alterado'`, [a.id])).rows[0];
    expect(ev).toMatchObject({ tamanho_antes: a.tamanho, encaminhado: true });
    const op = (await oportunidades.listar()).find((o) => o.codigo === '2026-050')!;
    expect(op.situacao_analise).toBe('com_alteracoes');
  });

  it('só a data mudou e o conteúdo é o mesmo: o hash confirma que está inalterado', async () => {
    const pt = '5 - Proposta Entregue/5.4 - 03.06.2026 R1/PT.pdf';
    fs.utimesSync(path.join(raiz, OP, ...pt.split('/')), new Date(), new Date('2026-06-20T12:00:00Z'));
    const r = await inventario.executar(pastaId);
    expect(r).toMatchObject({ alterados: 0, encaminhados: 0 });
    expect((await arquivo(pt)).modificado_em.toISOString()).toBe('2026-06-20T12:00:00.000Z');
  });

  it('arquivo removido e arquivo novo', async () => {
    fs.rmSync(path.join(raiz, OP, '2 - Estudo de Custo', '2.1 - Planilha Custo', 'Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm'));
    escrever(raiz, `${OP}/3 - Cotações/3.1 - Enviado/cotacao.pdf`, 'cotação');
    const r = await inventario.executar(pastaId);
    expect(r).toMatchObject({ novos: 1, removidos: 1, encaminhados: 1 });
    const rem = await arquivo('2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R1.xlsm');
    expect(rem.estado).toBe('removido');
    const t = (await db.query('SELECT situacao FROM tarefa WHERE chave = $1', [`analise:arquivo:${rem.id}`])).rows[0];
    expect(t.situacao).toBe('cancelada');
  });

  it('pasta ilegível não faz os arquivos conhecidos parecerem removidos', async () => {
    if (process.platform === 'win32' || process.getuid?.() === 0) return; // sem chmod efetivo
    const dir = path.join(raiz, OP, '1- Documentos do Cliente');
    fs.chmodSync(dir, 0o000);
    try {
      const r = await inventario.executar(pastaId);
      expect(r.removidos).toBe(0);
      expect(r.erros[0].caminho).toBe(`${OP}/1- Documentos do Cliente`);
    } finally {
      fs.chmodSync(dir, 0o755);
    }
  });

  it('lista as versões da planilha de custo e só grava o vigente indicado pelo usuário', async () => {
    const op = (await oportunidades.listar()).find((o) => o.codigo === '2026-050')!;
    const ec = await oportunidades.estudoCusto(op.id);
    expect(ec.escopos.map((e) => e.escopo)).toEqual(['']);
    const versoes = ec.escopos[0].versoes as { id: string; nome: string; revisao: string }[];
    // Plano de Ataque.xlsx é pequeno e não tem "Calculo LT" no nome; a R1 foi removida.
    expect(versoes.map((v) => v.nome)).toEqual(['Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.xlsm']);
    expect(ec.escopos[0].indicacao).toEqual([]);
    expect(op.vigentes).toEqual([]);

    const r2 = versoes[0];
    await oportunidades.indicarVigente(op.id, { escopo: '', vigente: { arquivoId: r2.id, reidi: 'com_reidi' } });
    const depois = await oportunidades.obter(op.id);
    expect(depois.vigentes).toEqual([
      { escopo: '', papel: 'vigente', reidi: 'com_reidi', arquivoId: r2.id, nome: r2.nome, revisao: 'R2' },
    ]);
  });

  it('estudo de leilão: um vigente por lote, com a variante sem REIDI', async () => {
    const op = (await oportunidades.listar()).find((o) => o.codigo === LEILAO)!;
    const ec = await oportunidades.estudoCusto(op.id);
    expect(ec.escopos.map((e) => e.escopo)).toEqual(['Lote 02 (AXIA)', 'Lote 04']);
    const lote4 = ec.escopos[1].versoes as { id: string; nome: string }[];
    const cierre = lote4.find((v) => v.nome.includes('CIERRE'))!;
    const sin = lote4.find((v) => v.nome.includes('SIN ANTICIPO'))!;
    const axia = (ec.escopos[0].versoes as { id: string }[])[0];

    await expect(oportunidades.indicarVigente(op.id, { escopo: 'Lote 04', vigente: { arquivoId: axia.id, reidi: null } }))
      .rejects.toThrow(/não é uma planilha de custo do escopo "Lote 04"/);
    await expect(oportunidades.indicarVigente(op.id, {
      escopo: 'Lote 04', vigente: { arquivoId: cierre.id, reidi: 'com_reidi' }, variante: { arquivoId: sin.id, reidi: 'com_reidi' },
    })).rejects.toThrow(/outra classificação/);

    await oportunidades.indicarVigente(op.id, {
      escopo: 'Lote 04', vigente: { arquivoId: cierre.id, reidi: 'com_reidi' }, variante: { arquivoId: sin.id, reidi: 'sem_reidi' },
    });
    await oportunidades.indicarVigente(op.id, { escopo: 'Lote 02 (AXIA)', vigente: { arquivoId: axia.id, reidi: 'com_reidi' } });
    // Nova indicação substitui a anterior do mesmo escopo, sem tocar no outro lote.
    await oportunidades.indicarVigente(op.id, { escopo: 'Lote 04', vigente: { arquivoId: sin.id, reidi: null } });
    const v = (await oportunidades.obter(op.id)).vigentes;
    expect(v.map((x) => [x.escopo, x.papel, x.reidi, x.arquivoId])).toEqual([
      ['Lote 02 (AXIA)', 'vigente', 'com_reidi', axia.id],
      ['Lote 04', 'vigente', null, sin.id],
    ]);
  });

  it('pasta de oportunidade apagada: oportunidade e arquivos dados como removidos', async () => {
    fs.renameSync(path.join(raiz, LEILAO), path.join(raiz, '..', `${path.basename(raiz)}-leilao-fora`));
    try {
      const r = await inventario.executar(pastaId);
      expect(r.oportunidades).toBe(1);
      expect(r.removidos).toBe(3);
      expect((await oportunidades.listar()).map((o) => o.codigo)).toEqual(['2026-050']);
    } finally {
      fs.renameSync(path.join(raiz, '..', `${path.basename(raiz)}-leilao-fora`), path.join(raiz, LEILAO));
    }
  });

  it('histórico de inventário', async () => {
    const h = await pastas.historico(pastaId);
    expect(h.length).toBeGreaterThanOrEqual(6);
    expect(h.every((i) => i.situacao === 'concluido')).toBe(true);
  });
});
