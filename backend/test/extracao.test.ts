// Extração da planilha vigente, persistência com origem, versionamento e carga inicial (add-cost-workbook-extraction).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/db.js';
import { carregarBase, pastaEEscopo, type Base } from '../src/extracao/carga-base.js';
import { ExtracaoService } from '../src/extracao/extracao.service.js';
import { TAREFA_EXTRACAO, type CargaExtracao } from '../src/extracao/tipos-tarefa.js';
import { Fila } from '../src/fila/fila.js';
import { InventarioService } from '../src/inventario/inventario.service.js';
import { OportunidadesService } from '../src/inventario/oportunidades.service.js';
import { PastasService } from '../src/inventario/pastas.service.js';
import { datos, montarPlanilha } from '../../packages/planilhas/tests/planilha-sintetica.js';
import { bancoLimpo, semBanco } from './banco.js';

const OP = '2026-050 - LT - ENGIE - Asa Branca';
const REL = '2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm';

function planilha(venda: number | { erro: string } = 510000000, cliente = 'ENGIE') {
  return montarPlanilha({
    'Info&Cond': { E10: 'CLIENTE :', U10: cliente },
    Datos: datos([[1, 500, 'Medeiros Neto II – João Neiva 2', 101.4356], [2, 500, 'Trecho 2', 172.7696]]),
    RT: {
      C8: 'SUMINISTROS', C24: 'SEÑALIZACIÓN', D24: 1816550, S24: 2611919, C28: 'SERVICIOS', C29: 'INGENIERIA', D29: 2662635, S29: 3753797,
      C42: 'TOTAL EPC', D42: 363101355, S42: venda,
    },
    BDI: { B2: 'Venta contrato', F2: 510000000, B19: 'Margen y beneficio bruto proyecto', E19: 0.1959, F19: 99884570 },
    R1: { C48: 'Longitud de la Línea', D48: 101.4356 },
    R2: { C48: 'Longitud de la Línea', D48: 180.2 },
    Risk1: { D7: 'Situación en propuesta', B30: 'SERVICIOS', C32: 'Caminos de acceso', D32: 'Empeoramiento', G32: 0.0041, H32: 'Alto', I32: 0.75, J32: 545373, L32: 409029 },
    S1: { C7: 'ACTIVIDAD', B126: 'COD', C126: 'LANZAMIENTO DE CABLES', B136: 15, C136: 'LANZAMIENTO DE CONDUCTORES', D136: 'km fase', E136: 304.3, P136: 9087.8, Q136: 2765471, AG136: 3848058 },
  });
}

describe.skipIf(semBanco)('extração da planilha de custo', () => {
  let db: Db;
  let raiz: string;
  let fila: Fila;
  let oportunidades: OportunidadesService;
  let extracao: ExtracaoService;
  let opId: string;
  let arquivoId: string;
  const arq = () => path.join(raiz, OP, ...REL.split('/'));

  /** Executa a próxima tarefa de extração da fila, como o trabalhador. */
  async function rodarTarefa() {
    const t = await fila.reservar([TAREFA_EXTRACAO]);
    expect(t).not.toBeNull();
    try {
      const r = await extracao.executar(t!.carga as unknown as CargaExtracao, t!.id);
      await fila.concluir(t!.id, r);
      return r;
    } catch (e) {
      await fila.falhar(t!, (e as Error).message);
      throw e;
    }
  }

  beforeAll(async () => {
    db = await bancoLimpo();
    fila = new Fila(db, { prazoTarefaMin: 30 });
    const inventario = new InventarioService(db, fila);
    const pastas = new PastasService(db, fila);
    oportunidades = new OportunidadesService(db);
    extracao = new ExtracaoService(db, fila, oportunidades);
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-extracao-'));
    fs.mkdirSync(path.dirname(arq()), { recursive: true });
    fs.writeFileSync(arq(), planilha());
    const r = await pastas.registrar(raiz);
    await inventario.executar(r.pasta.id);
    const op = (await oportunidades.listar()).find((o) => o.pasta === OP)!;
    opId = op.id;
    arquivoId = (await db.query<{ id: string }>('SELECT id FROM arquivo WHERE nome LIKE $1', ['Calculo LT%'])).rows[0].id;
  });

  afterAll(async () => {
    await db?.onModuleDestroy();
    if (raiz) fs.rmSync(raiz, { recursive: true, force: true });
  });

  it('exige a planilha vigente indicada antes de extrair', async () => {
    await expect(extracao.solicitar(opId, '')).rejects.toThrow(/Indique a planilha vigente/);
  });

  it('carga inicial: grava as ofertas com origem base.json, marca erro de cálculo, ignora fin e é única', async () => {
    const base: Base = {
      gerado_em: '2026-11-10T13:00:49.149Z',
      ofertas: [
        { key: `${OP}|calculo lt engie asa branca 2026 050`, arq: 'Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm', caminho: `BRA-2026/${OP}/${REL}`, mtime: '2026-06-15', st: 'OK', ok: true, v: 510000000 },
        { key: '004-2026/Lote 04|lote 4 5 2 cierre', arq: 'Lote 4.xlsm', st: 'Planilha com erro de cálculo (valores incompletos)', ok: false },
      ],
      linhas: [{ key: `${OP}|calculo lt engie asa branca 2026 050`, nome: 'Trecho 1', km: 101.44 }, { key: `${OP}|calculo lt engie asa branca 2026 050`, nome: 'Trecho 2' }],
      histogramas: [{ key: `${OP}|calculo lt engie asa branca 2026 050`, ini: '2026-05' }],
      producao: [{ key: `${OP}|calculo lt engie asa branca 2026 050`, lt: 1, ativ: [], fin: { civ: { i0: 1, v: [1] } }, d0: '2026-05-01' }],
      solos: [{ key: '004-2026/Lote 04|lote 4 5 2 cierre', lt: 2, itens: [] }],
    };
    const r = await carregarBase(db, base);
    expect(r).toMatchObject({ ofertas: 2, linhas: 2, histogramas: 1, producao: 1, solos: 1, ligadas: 1, comErroDeCalculo: 1, semOferta: [] });
    const ofertas = (await db.query(`SELECT pasta, escopo, origem, situacao, base_erro_calculo, arquivo_nome, oportunidade_id::text FROM extracao WHERE origem = 'base.json' ORDER BY id`)).rows;
    expect(ofertas).toEqual([
      { pasta: OP, escopo: '', origem: 'base.json', situacao: 'concluida', base_erro_calculo: false, arquivo_nome: 'Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm', oportunidade_id: opId },
      { pasta: '004-2026', escopo: 'Lote 04', origem: 'base.json', situacao: 'concluida', base_erro_calculo: true, arquivo_nome: 'Lote 4.xlsm', oportunidade_id: null },
    ]);
    const prod = (await db.query(`SELECT linha, dados, origem FROM carga_inicial_registro WHERE bloco = 'producao'`)).rows[0];
    expect(prod).toMatchObject({ linha: 1, origem: 'base.json' });
    expect(prod.dados).not.toHaveProperty('fin');
    expect((await db.query(`SELECT linha FROM carga_inicial_registro WHERE bloco = 'linhas' ORDER BY indice`)).rows.map((x) => x.linha)).toEqual([1, 2]);
    await expect(carregarBase(db, base)).rejects.toThrow(/já foi feita/);
    expect(pastaEEscopo('004-2026/Lote 02 (AXIA)|calculo lt axia')).toEqual({ pasta: '004-2026', escopo: 'Lote 02 (AXIA)' });
  });

  it('extrai a vigente, grava cada valor com a célula de origem e substitui a carga inicial', async () => {
    await oportunidades.indicarVigente(opId, { escopo: '', vigente: { arquivoId, reidi: 'com_reidi' } });
    const s = await extracao.solicitar(opId, '');
    expect(s.criada).toBe(true);
    expect((await extracao.solicitar(opId, '')).criada).toBe(false); // mesma tarefa ativa
    const antes = fs.statSync(arq());
    const r = await rodarTarefa();
    const depois = fs.statSync(arq());
    expect([depois.size, depois.mtimeMs]).toEqual([antes.size, antes.mtimeMs]);
    expect(r.reaproveitada).toBe(false);

    const ext = (await db.query(`SELECT * FROM extracao WHERE id = $1`, [r.extracaoId])).rows[0];
    expect(ext).toMatchObject({ situacao: 'concluida', origem: 'planilha', escopo: '', mapa_versao: '1.1.0', arquivo_nome: path.basename(REL) });
    const linhas = (await db.query(`SELECT numero, extensao_km, extensao_datos_km, fonte_extensao, origem, abas FROM extracao_linha WHERE extracao_id = $1 ORDER BY numero`, [r.extracaoId])).rows;
    // Extensão oficial: a de R{n}; a de Datos fica para conferência.
    expect(linhas.map((l) => [l.numero, l.extensao_km, l.fonte_extensao, l.origem.extensao_km, l.extensao_datos_km, l.abas.R]))
      .toEqual([[1, 101.4356, 'R1', 'R1!D48', 101.4356, 'R1'], [2, 180.2, 'R2', 'R2!D48', 172.7696, 'R2']]);
    const risco = (await db.query(`SELECT categoria, nome, classe, extra_custo, origem FROM extracao_risco WHERE extracao_id = $1`, [r.extracaoId])).rows;
    expect(risco).toEqual([{ categoria: 'SERVICIOS', nome: 'Caminos de acceso', classe: 'Alto', extra_custo: 409029, origem: expect.objectContaining({ extra_custo: 'Risk1!L32' }) }]);
    const total = (await db.query(`SELECT custo_neto, venda, origem FROM extracao_grupo_custo WHERE extracao_id = $1 AND tipo = 'total'`, [r.extracaoId])).rows[0];
    expect(total).toMatchObject({ custo_neto: 363101355, venda: 510000000 });
    expect(total.origem).toMatchObject({ custo_neto: 'RT!D42', venda: 'RT!S42' });
    const lanc = (await db.query(`SELECT unidade, quantidade, custo_total, venda, grupo, origem FROM extracao_atividade WHERE extracao_id = $1 AND nome = 'LANZAMIENTO DE CONDUCTORES'`, [r.extracaoId])).rows[0];
    expect(lanc).toMatchObject({ unidade: 'km fase', quantidade: 304.3, custo_total: 2765471, venda: 3848058, grupo: 'LANZAMIENTO DE CABLES' });
    expect(lanc.origem.venda).toBe('S1!AG136');
    const margem = (await db.query(`SELECT valor_numero, origem FROM extracao_financeiro WHERE extracao_id = $1 AND chave = 'margem_bruta_pct'`, [r.extracaoId])).rows[0];
    expect(margem).toEqual({ valor_numero: 0.1959, origem: 'BDI!E19' });

    // A carga inicial da mesma oportunidade deixa de valer.
    const base = (await db.query(`SELECT situacao, substituida_por::text FROM extracao WHERE origem = 'base.json' AND pasta = $1`, [OP])).rows[0];
    expect(base).toEqual({ situacao: 'substituida', substituida_por: r.extracaoId });
    const outra = (await db.query(`SELECT situacao FROM extracao WHERE origem = 'base.json' AND pasta = '004-2026'`)).rows[0];
    expect(outra.situacao).toBe('concluida');

    // Conferência: linhas, abas, extensão divergente, recálculo.
    const c = await extracao.conferencia(opId, '');
    expect(c.extracao).toMatchObject({ situacao: 'concluida', atual: true });
    const resumo = c.extracao!.resumo!;
    expect(resumo.linhas).toHaveLength(2);
    expect(resumo.extensao_total_km).toBeCloseTo(281.6356, 4);
    expect(resumo.riscos).toBe(1);
    expect(resumo.extensao.divergencias).toEqual([expect.objectContaining({ aba: 'R2', celula: 'D48' })]);
    expect(resumo.identificacao.situacao).toBe('confere');
    expect(resumo.recalculo.mensagem).toMatch(/Não é possível confirmar/);
    expect(resumo.abas.ausentes).toEqual(expect.arrayContaining(['HT', 'K']));
    expect(c.carga_inicial).toEqual([expect.objectContaining({ situacao: 'substituida' })]);
  });

  it('não refaz a mesma versão; uma versão nova do arquivo gera outra extração e mantém o histórico', async () => {
    await extracao.solicitar(opId, '');
    expect((await rodarTarefa()).reaproveitada).toBe(true);
    // Nova versão: erro de fórmula na venda total e outro cliente em Info&Cond.
    fs.writeFileSync(arq(), planilha({ erro: '#REF!' }, 'CELEO'));
    const t = new Date(Date.now() + 60_000);
    fs.utimesSync(arq(), t, t);
    await new InventarioService(db, fila).executar((await db.query('SELECT id FROM pasta_raiz')).rows[0].id);
    await extracao.solicitar(opId, '');
    const r = await rodarTarefa();
    expect(r.reaproveitada).toBe(false);
    const n = (await db.query(`SELECT count(*)::int AS n FROM extracao WHERE origem = 'planilha' AND situacao = 'concluida'`)).rows[0].n;
    expect(n).toBe(2);
    const total = (await db.query(`SELECT venda, erros FROM extracao_grupo_custo WHERE extracao_id = $1 AND tipo = 'total'`, [r.extracaoId])).rows[0];
    expect(total).toEqual({ venda: null, erros: { venda: '#REF!' } });
    const c = await extracao.conferencia(opId, '');
    expect(c.extracao!.id).toBe(r.extracaoId);
    expect(c.extracao!.resumo!.erros_formula).toMatchObject({ total: 1, por_aba: { RT: 1 }, tipos: { '#REF!': 1 } });
    expect(c.extracao!.resumo!.identificacao.situacao).toBe('divergente');
    expect(c.ocorrencias[0]).toMatchObject({ tipo: 'identificacao_divergente', encontrado: 'CELEO' });
    expect(c.historico).toHaveLength(2);
    // Forçar refaz a mesma versão; a anterior fica como substituída.
    await extracao.solicitar(opId, '', true);
    const f = await rodarTarefa();
    expect(f.reaproveitada).toBe(false);
    expect((await db.query(`SELECT situacao, substituida_por::text FROM extracao WHERE id = $1`, [r.extracaoId])).rows[0]).toEqual({ situacao: 'substituida', substituida_por: f.extracaoId });
  });

  it('falha de leitura fica registrada na extração e na tarefa', async () => {
    fs.writeFileSync(arq(), 'não é planilha');
    const t = new Date(Date.now() + 120_000);
    fs.utimesSync(arq(), t, t);
    await extracao.solicitar(opId, '');
    await expect(rodarTarefa()).rejects.toThrow(/não é uma planilha/);
    const ult = (await db.query(`SELECT situacao, erro FROM extracao WHERE origem = 'planilha' ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(ult.situacao).toBe('falhou');
    expect(ult.erro).toMatch(/não é uma planilha/);
  });
});
