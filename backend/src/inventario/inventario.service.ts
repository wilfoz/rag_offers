import { createHash } from 'node:crypto';
import { createReadStream, type Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Db } from '../db/db.js';
import { Fila } from '../fila/fila.js';
import { lerCaminho, situacaoInicial, type SituacaoArquivo } from './caminho.js';
import { lerNomeOportunidade, type Categoria } from './nome-pasta.js';
import { chaveAnalise, TAREFA_ANALISE } from './tipos-tarefa.js';
import { sobPastaIlegivel, varrer, type ArquivoVisto, type ErroVarredura } from './varredura.js';

export interface ResumoInventario {
  inventarioId: string;
  oportunidades: number;
  arquivos: number;
  novos: number;
  alterados: number;
  inalterados: number;
  removidos: number;
  foraDaAnalise: number;
  apenasNuvem: number;
  /** Arquivos encaminhados para análise neste inventário (só novos e alterados). */
  encaminhados: number;
  erros: ErroVarredura[];
}

interface ArquivoBanco {
  id: string;
  caminho: string;
  tamanho: string;
  modificado_em: Date;
  hash: string | null;
  estado: 'novo' | 'inalterado' | 'alterado' | 'removido';
  situacao: SituacaoArquivo;
  extensao: string;
}

interface Contagem { novos: number; alterados: number; inalterados: number; removidos: number; encaminhados: number }

export async function sha256(arquivo: string): Promise<string> {
  const h = createHash('sha256');
  for await (const parte of createReadStream(arquivo)) h.update(parte as Buffer);
  return h.digest('hex');
}

/** Pastas de primeiro nível que não são oportunidades. */
const PASTA_SISTEMA_RE = /^(\$recycle\.bin|system volume information|\..*)$/i;

/**
 * Inventário de uma pasta raiz (tarefas 3.2 a 3.5): reconhece as oportunidades, varre os arquivos,
 * marca novos, alterados, inalterados e removidos e encaminha para análise só os novos e os alterados.
 * Nunca escreve na pasta de origem.
 */
@Injectable()
export class InventarioService {
  private readonly log = new Logger('Inventario');

  constructor(private readonly db: Db, private readonly fila: Fila) {}

  async executar(pastaRaizId: string, tarefaId: string | null = null): Promise<ResumoInventario> {
    const pasta = (await this.db.query<{ id: string; caminho: string }>('SELECT id, caminho FROM pasta_raiz WHERE id = $1', [pastaRaizId])).rows[0];
    if (!pasta) throw new NotFoundException(`Pasta raiz ${pastaRaizId} não registrada`);
    const inv = (await this.db.query<{ id: string }>(
      'INSERT INTO inventario (pasta_raiz_id, tarefa_id) VALUES ($1, $2) RETURNING id', [pasta.id, tarefaId],
    )).rows[0];
    try {
      const resumo = await this.inventariar(pasta, inv.id);
      await this.db.query(
        `UPDATE inventario SET situacao = 'concluido', concluido_em = now(), oportunidades = $2, arquivos = $3,
           novos = $4, alterados = $5, inalterados = $6, removidos = $7, fora_da_analise = $8, apenas_nuvem = $9,
           encaminhados = $10, erros = $11 WHERE id = $1`,
        [inv.id, resumo.oportunidades, resumo.arquivos, resumo.novos, resumo.alterados, resumo.inalterados, resumo.removidos,
          resumo.foraDaAnalise, resumo.apenasNuvem, resumo.encaminhados, JSON.stringify(resumo.erros)],
      );
      this.log.log(`inventário ${inv.id}: ${resumo.arquivos} arquivos, ${resumo.novos} novos, ${resumo.alterados} alterados, ` +
        `${resumo.removidos} removidos, ${resumo.encaminhados} encaminhados`);
      return resumo;
    } catch (e) {
      await this.db.query(
        `UPDATE inventario SET situacao = 'falhou', concluido_em = now(), erro = $2 WHERE id = $1`, [inv.id, (e as Error).message],
      );
      throw e;
    }
  }

  private async inventariar(pasta: { id: string; caminho: string }, inventarioId: string): Promise<ResumoInventario> {
    let entradas: Dirent[];
    try {
      entradas = await fs.readdir(pasta.caminho, { withFileTypes: true });
    } catch (e) {
      throw new Error(`Não foi possível ler a pasta raiz ${pasta.caminho}: ${(e as NodeJS.ErrnoException).code ?? e}`);
    }
    const nomes = entradas.filter((e) => e.isDirectory() && !PASTA_SISTEMA_RE.test(e.name)).map((e) => e.name).sort();
    const presentes: { id: string; pasta: string; categoria: Categoria }[] = [];
    for (const nome of nomes) {
      const n = lerNomeOportunidade(nome);
      const r = await this.db.query<{ id: string; pasta: string; categoria: Categoria }>(
        `INSERT INTO oportunidade (pasta_raiz_id, pasta, categoria, codigo, tipo, cliente, empreendimento)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (pasta_raiz_id, pasta) DO UPDATE SET categoria = EXCLUDED.categoria, codigo = EXCLUDED.codigo,
           tipo = EXCLUDED.tipo, cliente = EXCLUDED.cliente, empreendimento = EXCLUDED.empreendimento, removida_em = NULL
         RETURNING id, pasta, categoria`,
        [pasta.id, nome, n.categoria, n.codigo, n.tipo, n.cliente, n.empreendimento],
      );
      presentes.push(r.rows[0]);
    }
    const sumidas = (await this.db.query<{ id: string; pasta: string }>(
      `UPDATE oportunidade SET removida_em = now()
       WHERE pasta_raiz_id = $1 AND removida_em IS NULL AND NOT (pasta = ANY($2::text[])) RETURNING id, pasta`,
      [pasta.id, nomes],
    )).rows;

    const total: Contagem = { novos: 0, alterados: 0, inalterados: 0, removidos: 0, encaminhados: 0 };
    const erros: ErroVarredura[] = [];
    let arquivos = 0;
    const somar = (c: Contagem) => { for (const k of Object.keys(total) as (keyof Contagem)[]) total[k] += c[k]; };

    for (const op of presentes) {
      const dir = path.join(pasta.caminho, op.pasta);
      const v = await varrer(dir);
      arquivos += v.arquivos.length;
      erros.push(...v.erros.map((e) => ({ caminho: e.caminho ? `${op.pasta}/${e.caminho}` : op.pasta, erro: e.erro })));
      somar(await this.compararOportunidade(inventarioId, op.id, dir, v.arquivos, v.erros));
    }
    // Oportunidade cuja pasta sumiu: os seus arquivos são dados como removidos.
    for (const op of sumidas) somar(await this.compararOportunidade(inventarioId, op.id, '', [], []));

    const sit = (await this.db.query<{ situacao: SituacaoArquivo; n: string }>(
      `SELECT a.situacao, count(*) AS n FROM arquivo a JOIN oportunidade o ON o.id = a.oportunidade_id
       WHERE o.pasta_raiz_id = $1 AND a.estado <> 'removido' GROUP BY a.situacao`, [pasta.id],
    )).rows;
    const porSituacao = (s: SituacaoArquivo) => Number(sit.find((r) => r.situacao === s)?.n ?? 0);
    return {
      inventarioId, oportunidades: presentes.length, arquivos, ...total,
      foraDaAnalise: porSituacao('fora_da_analise'), apenasNuvem: porSituacao('apenas_nuvem'), erros,
    };
  }

  /** Compara o que foi visto na pasta com o que o banco conhece e grava o resultado numa transação. */
  private async compararOportunidade(
    inventarioId: string, oportunidadeId: string, dir: string, vistos: ArquivoVisto[], erros: ErroVarredura[],
  ): Promise<Contagem> {
    const conhecidos = new Map((await this.db.query<ArquivoBanco>(
      'SELECT id, caminho, tamanho, modificado_em, hash, estado, situacao, extensao FROM arquivo WHERE oportunidade_id = $1',
      [oportunidadeId],
    )).rows.map((r) => [r.caminho, r]));

    const novos: ArquivoVisto[] = [];
    const inalterados: string[] = [];
    const confirmados: { ex: ArquivoBanco; a: ArquivoVisto; hash: string | null }[] = [];
    const alterados: { ex: ArquivoBanco; a: ArquivoVisto; hash: string | null }[] = [];

    for (const a of vistos) {
      const ex = conhecidos.get(a.caminho);
      if (!ex) { novos.push(a); continue; }
      conhecidos.delete(a.caminho);
      const mesmo = Number(ex.tamanho) === a.tamanho && ex.modificado_em.getTime() === a.modificadoEm.getTime();
      if (mesmo) {
        if (ex.estado === 'removido') confirmados.push({ ex, a, hash: ex.hash });
        else inalterados.push(ex.id);
        continue;
      }
      // Tamanho ou data mudaram: o hash confirma se o conteúdo mudou (nunca para arquivos só na nuvem).
      let hash: string | null = null;
      if (ex.situacao !== 'apenas_nuvem') hash = await sha256(path.join(dir, a.caminho)).catch(() => null);
      if (hash && ex.hash && hash === ex.hash) confirmados.push({ ex, a, hash });
      else alterados.push({ ex, a, hash });
    }
    const removidos = [...conhecidos.values()].filter((ex) => ex.estado !== 'removido' && !sobPastaIlegivel(ex.caminho, erros));

    return this.db.transacao(async (c) => {
      const encaminhar: string[] = [];
      await this.inserirNovos(c, inventarioId, oportunidadeId, novos, encaminhar);
      if (inalterados.length) {
        await c.query(`UPDATE arquivo SET estado = 'inalterado' WHERE id = ANY($1::bigint[]) AND estado <> 'inalterado'`, [inalterados]);
      }
      for (const { ex, a, hash } of confirmados) {
        await c.query(
          `UPDATE arquivo SET estado = 'inalterado', modificado_em = $2, hash = $3, removido_em = NULL, atualizado_em = now() WHERE id = $1`,
          [ex.id, a.modificadoEm, hash],
        );
      }
      for (const { ex, a, hash } of alterados) {
        const r = await c.query<{ situacao: SituacaoArquivo }>(
          `UPDATE arquivo SET estado = 'alterado', tamanho = $2, modificado_em = $3, hash = $4, removido_em = NULL,
             situacao = CASE WHEN situacao = 'analisado' THEN 'a_analisar' ELSE situacao END, atualizado_em = now()
           WHERE id = $1 RETURNING situacao`,
          [ex.id, a.tamanho, a.modificadoEm, hash],
        );
        const enc = r.rows[0].situacao === 'a_analisar';
        if (enc) encaminhar.push(ex.id);
        await c.query(
          `INSERT INTO arquivo_evento (inventario_id, arquivo_id, estado, tamanho_antes, modificado_antes, encaminhado)
           VALUES ($1, $2, 'alterado', $3, $4, $5)`,
          [inventarioId, ex.id, ex.tamanho, ex.modificado_em, enc],
        );
      }
      if (removidos.length) {
        const ids = removidos.map((r) => r.id);
        await c.query(`UPDATE arquivo SET estado = 'removido', removido_em = now(), atualizado_em = now() WHERE id = ANY($1::bigint[])`, [ids]);
        await c.query(
          `INSERT INTO arquivo_evento (inventario_id, arquivo_id, estado) SELECT $1, id, 'removido' FROM unnest($2::bigint[]) AS id`,
          [inventarioId, ids],
        );
        await this.fila.cancelarPendentes(ids.map(chaveAnalise), c);
      }
      const encaminhados = await this.fila.enfileirarLote(
        TAREFA_ANALISE, encaminhar.map((id) => ({ carga: { arquivoId: id }, chave: chaveAnalise(id) })), c,
      );
      return {
        novos: novos.length, alterados: alterados.length, inalterados: inalterados.length + confirmados.length,
        removidos: removidos.length, encaminhados,
      };
    });
  }

  private async inserirNovos(c: PoolClient, inventarioId: string, oportunidadeId: string, novos: ArquivoVisto[], encaminhar: string[]) {
    for (let i = 0; i < novos.length; i += 500) {
      const lote = novos.slice(i, i + 500).map((a) => {
        const info = lerCaminho(a.caminho);
        return { a, info, situacao: situacaoInicial(info.extensao) };
      });
      const r = await c.query<{ id: string; situacao: SituacaoArquivo }>(
        `INSERT INTO arquivo (oportunidade_id, caminho, nome, extensao, tamanho, modificado_em, secao, remessa_data, revisao, situacao, estado)
         SELECT $1::bigint, *, 'novo' FROM unnest($2::text[], $3::text[], $4::text[], $5::bigint[], $6::timestamptz[], $7::text[], $8::date[], $9::text[], $10::text[])
         RETURNING id, situacao`,
        [oportunidadeId, lote.map((l) => l.a.caminho), lote.map((l) => l.info.nome), lote.map((l) => l.info.extensao),
          lote.map((l) => l.a.tamanho), lote.map((l) => l.a.modificadoEm), lote.map((l) => l.info.secao),
          lote.map((l) => l.info.remessaData), lote.map((l) => l.info.revisao), lote.map((l) => l.situacao)],
      );
      const ids = r.rows.map((x) => x.id);
      encaminhar.push(...r.rows.filter((x) => x.situacao === 'a_analisar').map((x) => x.id));
      await c.query(
        `INSERT INTO arquivo_evento (inventario_id, arquivo_id, estado, encaminhado)
         SELECT $1, a.id, 'novo', a.situacao = 'a_analisar' FROM arquivo a WHERE a.id = ANY($2::bigint[])`,
        [inventarioId, ids],
      );
    }
  }
}
