import type { ExtracaoPlanilha, Valor } from '@rag-ofertas/planilhas';
import type { Executor } from '../db/db.js';

const numero = (v: Valor | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const texto = (v: Valor | undefined): string | null => (typeof v === 'string' ? v : null);
const vazioNulo = (o: Record<string, unknown> | undefined) => (o && Object.keys(o).length ? o : null);

/** Insere as linhas numa só instrução (jsonb_to_recordset). `colunas` dá o nome e o tipo SQL de cada campo. */
async function inserir(ex: Executor, tabela: string, colunas: Record<string, string>, linhas: Record<string, unknown>[]): Promise<void> {
  // Lotes para não montar um JSON grande demais numa instrução.
  for (let i = 0; i < linhas.length; i += 2000) {
    const lote = linhas.slice(i, i + 2000);
    const nomes = Object.keys(colunas);
    await ex.query(
      `INSERT INTO ${tabela} (${nomes.join(', ')})
       SELECT ${nomes.join(', ')} FROM jsonb_to_recordset($1::jsonb) AS x(${nomes.map((n) => `${n} ${colunas[n]}`).join(', ')})`,
      [JSON.stringify(lote)],
    );
  }
}

/** Grava o resultado da extração nas tabelas (tarefas 4.1 e 4.2): cada valor com a aba e a célula de origem. */
export async function gravarExtracao(ex: Executor, extracaoId: string, x: ExtracaoPlanilha): Promise<void> {
  const id = Number(extracaoId);
  await inserir(ex, 'extracao_linha',
    { extracao_id: 'bigint', numero: 'int', tensao_kv: 'float8', nome: 'text', extensao_km: 'float8', extensao_datos_km: 'float8', fonte_extensao: 'text', ufs: 'jsonb', abas: 'jsonb', origem: 'jsonb' },
    x.linhas.map((l) => ({ extracao_id: id, numero: l.numero, tensao_kv: l.tensao_kv, nome: l.nome, extensao_km: l.extensao_km, extensao_datos_km: l.extensao_datos_km, fonte_extensao: l.fonte_extensao, ufs: l.ufs, abas: l.abas, origem: l.origem })));

  const grupos = x.itens.filter((i) => i.tabela === 'grupos_custo');
  await inserir(ex, 'extracao_grupo_custo', {
    extracao_id: 'bigint', linha: 'int', aba: 'text', ordem: 'int', secao: 'text', tipo: 'text', nome: 'text',
    custo_neto: 'float8', custo_impostos: 'float8', faturamento_direto: 'float8', custo_elecnor: 'float8', custo_sobressalentes: 'float8',
    venda: 'float8', venda_sem_seguros: 'float8', origem: 'jsonb', erros: 'jsonb',
  }, grupos.map((g) => ({
    extracao_id: id, linha: g.linha, aba: g.aba, ordem: g.ordem, secao: g.secao, tipo: g.tipo, nome: g.nome,
    custo_neto: numero(g.valores.custo_neto), custo_impostos: numero(g.valores.custo_impostos), faturamento_direto: numero(g.valores.faturamento_direto),
    custo_elecnor: numero(g.valores.custo_elecnor), custo_sobressalentes: numero(g.valores.custo_sobressalentes),
    venda: numero(g.valores.venda), venda_sem_seguros: numero(g.valores.venda_sem_seguros), origem: g.origem, erros: vazioNulo(g.erros),
  })));

  const ativ = x.itens.filter((i) => i.tabela === 'atividades');
  await inserir(ex, 'extracao_atividade', {
    extracao_id: 'bigint', linha: 'int', aba: 'text', ordem: 'int', tipo: 'text', codigo: 'text', grupo: 'text', subgrupo: 'text', nome: 'text',
    unidade: 'text', quantidade: 'float8', custo_unitario: 'float8', custo_total: 'float8', por_km: 'float8', por_torre: 'float8', venda: 'float8',
    valores: 'jsonb', origem: 'jsonb', erros: 'jsonb',
  }, ativ.map((a) => ({
    extracao_id: id, linha: a.linha, aba: a.aba, ordem: a.ordem, tipo: a.tipo, codigo: texto(a.valores.codigo), grupo: a.grupo, subgrupo: a.subgrupo,
    nome: a.nome, unidade: texto(a.valores.unidade), quantidade: numero(a.valores.quantidade), custo_unitario: numero(a.valores.custo_unitario),
    custo_total: numero(a.valores.custo_total), por_km: numero(a.valores.por_km), por_torre: numero(a.valores.por_torre), venda: numero(a.valores.venda),
    valores: a.valores, origem: a.origem, erros: vazioNulo(a.erros),
  })));

  await inserir(ex, 'extracao_cronograma', {
    extracao_id: 'bigint', linha: 'int', aba: 'text', ordem: 'int', secao: 'text', grupo: 'text', subgrupo: 'text', nome: 'text', unidade: 'text',
    quantidade: 'float8', equipes: 'int', mes_inicio: 'float8', mes_fim: 'float8', origem: 'jsonb',
  }, x.cronograma.map((c) => ({ extracao_id: id, ...c })));

  await inserir(ex, 'extracao_histograma', {
    extracao_id: 'bigint', linha: 'int', aba: 'text', bloco: 'text', ordem: 'int', codigo: 'text', nome: 'text', unidade: 'text',
    meses: 'jsonb', origem: 'text', origem_nome: 'text',
  }, x.histograma.map((h) => ({ extracao_id: id, linha: h.linha, aba: h.aba, bloco: h.bloco, ordem: h.ordem, codigo: h.codigo, nome: h.nome, unidade: h.unidade, meses: h.meses, origem: h.origem, origem_nome: h.origemNome })));

  const riscos = x.itens.filter((i) => i.tabela === 'riscos');
  await inserir(ex, 'extracao_risco', {
    extracao_id: 'bigint', linha: 'int', aba: 'text', ordem: 'int', categoria: 'text', nome: 'text', situacao: 'text', riscos_perceptiveis: 'text',
    consideracao: 'text', impacto_custo_pct: 'float8', classe: 'text', ponderacao: 'float8', impacto_ponderado: 'float8', extra_custo: 'float8', extra_custo_pct: 'float8',
    valores: 'jsonb', origem: 'jsonb', erros: 'jsonb',
  }, riscos.map((r) => ({
    extracao_id: id, linha: r.linha, aba: r.aba, ordem: r.ordem, categoria: r.secao, nome: r.nome, situacao: texto(r.valores.situacao),
    riscos_perceptiveis: texto(r.valores.riscos_perceptiveis), consideracao: r.valores.consideracao == null ? null : String(r.valores.consideracao),
    impacto_custo_pct: numero(r.valores.impacto_custo_pct), classe: texto(r.valores.classe), ponderacao: numero(r.valores.ponderacao),
    impacto_ponderado: numero(r.valores.impacto_ponderado), extra_custo: numero(r.valores.extra_custo), extra_custo_pct: numero(r.valores.extra_custo_pct),
    valores: r.valores, origem: r.origem, erros: vazioNulo(r.erros),
  })));

  const des = x.itens.filter((i) => i.categoria === 'desembolso');
  await inserir(ex, 'extracao_desembolso', {
    extracao_id: 'bigint', linha: 'int', aba: 'text', tabela: 'text', ordem: 'int', secao: 'text', tipo: 'text', nome: 'text',
    valores: 'jsonb', meses: 'jsonb', origem: 'jsonb', origem_meses: 'text', erros: 'jsonb',
  }, des.map((d) => ({
    extracao_id: id, linha: d.linha, aba: d.aba, tabela: d.tabela, ordem: d.ordem, secao: d.secao, tipo: d.tipo, nome: d.nome,
    valores: d.valores, meses: d.meses ?? null, origem: d.origem, origem_meses: d.origemMeses ?? null, erros: vazioNulo(d.erros),
  })));

  await inserir(ex, 'extracao_indicador', {
    extracao_id: 'bigint', categoria: 'text', aba: 'text', linha: 'int', grupo: 'text', chave: 'text', valor_numero: 'float8', valor_texto: 'text',
    unidade: 'text', origem: 'text', erro: 'text',
  }, x.campos.map((c) => ({
    extracao_id: id, categoria: c.categoria, aba: c.aba, linha: c.linha, grupo: c.grupo, chave: c.chave, valor_numero: numero(c.valor), valor_texto: texto(c.valor),
    unidade: c.unidade ?? null, origem: c.origem, erro: c.erro ?? null,
  })));

  await inserir(ex, 'extracao_dado_tecnico', {
    extracao_id: 'bigint', aba: 'text', linha: 'int', grupo: 'text', chave: 'text', valor_numero: 'float8', valor_texto: 'text', unidade: 'text', origem: 'text', erro: 'text',
  }, x.dadosTecnicos.map((d) => ({
    extracao_id: id, aba: d.aba, linha: d.linha, grupo: d.grupo, chave: d.chave, valor_numero: numero(d.valor), valor_texto: texto(d.valor),
    unidade: d.unidade ?? null, origem: d.origem, erro: d.erro ?? null,
  })));

  if (x.equipes.length) {
    const ids = (await ex.query<{ id: string; numero: number }>(
      `INSERT INTO extracao_equipe (extracao_id, numero, descricao, pessoas, cargos, origem)
       SELECT $1, numero, descricao, pessoas, cargos, origem FROM jsonb_to_recordset($2::jsonb) AS x(numero int, descricao text, pessoas float8, cargos int, origem jsonb)
       ON CONFLICT (extracao_id, numero) DO NOTHING
       RETURNING id, numero`,
      [id, JSON.stringify(x.equipes.map((e) => ({ numero: e.numero, descricao: e.descricao, pessoas: e.pessoas, cargos: e.cargos, origem: e.origem })))],
    )).rows;
    const porNumero = new Map(ids.map((r) => [r.numero, Number(r.id)]));
    const vistos = new Set<number>();
    const itens = x.equipes.flatMap((e) => {
      // Número de equipe repetido na aba: vale o primeiro bloco (o UNIQUE descarta os demais).
      if (vistos.has(e.numero)) return [];
      vistos.add(e.numero);
      return e.itens.map((i) => ({ equipe_id: porNumero.get(e.numero), tipo: i.tipo, ordem: i.ordem, codigo: i.codigo, nome: i.nome, quantidade: i.quantidade, valores: i.valores, origem: i.origem, erros: vazioNulo(i.erros) }));
    });
    await inserir(ex, 'extracao_equipe_item', {
      equipe_id: 'bigint', tipo: 'text', ordem: 'int', codigo: 'float8', nome: 'text', quantidade: 'float8', valores: 'jsonb', origem: 'jsonb', erros: 'jsonb',
    }, itens);
  }

  await inserir(ex, 'extracao_ocorrencia', {
    extracao_id: 'bigint', tipo: 'text', aba: 'text', celula: 'text', detalhe: 'text', esperado: 'text', encontrado: 'text',
  }, x.ocorrencias.map((o) => ({ extracao_id: id, tipo: o.tipo, aba: o.aba, celula: o.celula ?? null, detalhe: o.detalhe, esperado: o.esperado ?? null, encontrado: o.encontrado ?? null })));
}
