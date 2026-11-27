import path from 'node:path';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CALC_EXT_RE, MIN_CALC_BYTES, SKIP_DIR_RE, SUPERADO_RE } from '@rag-ofertas/planilhas';
import { Db } from '../db/db.js';
import { escopoCusto } from './caminho.js';
import type { Categoria } from './nome-pasta.js';
import { TAREFA_ANALISE } from './tipos-tarefa.js';

export type Reidi = 'com_reidi' | 'sem_reidi';
export type SituacaoAnalise = 'nao_analisada' | 'em_analise' | 'com_alteracoes' | 'analisada';

export interface IndicacaoVigente {
  escopo: string;
  vigente: { arquivoId: string; reidi: Reidi | null };
  variante?: { arquivoId: string; reidi: Reidi } | null;
}

/**
 * Em `analisados` entram os arquivos com alguma análise registrada, mesmo que tenham mudado depois.
 *  conta os arquivos com alguma análise registrada, mesmo que tenham mudado depois.
 */
export function situacaoAnalise(c: { analisados: number; a_analisar: number; em_execucao: number }): SituacaoAnalise {
  if (c.em_execucao > 0) return 'em_analise';
  if (c.analisados === 0) return 'nao_analisada';
  return c.a_analisar > 0 ? 'com_alteracoes' : 'analisada';
}

const LISTA_SQL = `
  SELECT o.id, o.pasta, o.categoria, o.codigo, o.tipo, o.cliente, o.empreendimento, o.criada_em,
         p.id AS pasta_raiz_id, p.caminho AS pasta_raiz,
         count(a.id) FILTER (WHERE a.estado <> 'removido')::int AS arquivos,
         count(a.id) FILTER (WHERE a.estado <> 'removido' AND a.analisado_em IS NOT NULL)::int AS analisados,
         count(a.id) FILTER (WHERE a.estado <> 'removido' AND a.situacao = 'a_analisar')::int AS a_analisar,
         count(a.id) FILTER (WHERE a.estado = 'alterado' AND a.situacao = 'a_analisar')::int AS alterados_pendentes,
         count(a.id) FILTER (WHERE a.estado <> 'removido' AND a.situacao = 'fora_da_analise')::int AS fora_da_analise,
         count(a.id) FILTER (WHERE a.estado <> 'removido' AND a.situacao = 'apenas_nuvem')::int AS apenas_nuvem,
         max(a.analisado_em) AS ultima_analise,
         (SELECT count(*) FROM tarefa t JOIN arquivo x ON x.id = (t.carga->>'arquivoId')::bigint
           WHERE t.tipo = '${TAREFA_ANALISE}' AND t.situacao = 'em_execucao' AND x.oportunidade_id = o.id)::int AS em_execucao,
         (SELECT coalesce(json_agg(json_build_object('escopo', v.escopo, 'papel', v.papel, 'reidi', v.reidi,
             'arquivoId', v.arquivo_id::text, 'nome', x.nome, 'revisao', x.revisao) ORDER BY v.escopo, v.papel DESC), '[]')
           FROM estudo_custo_vigente v JOIN arquivo x ON x.id = v.arquivo_id WHERE v.oportunidade_id = o.id) AS vigentes
  FROM oportunidade o
  JOIN pasta_raiz p ON p.id = o.pasta_raiz_id
  LEFT JOIN arquivo a ON a.oportunidade_id = o.id
  WHERE o.removida_em IS NULL`;

export interface VigenteResumo { escopo: string; papel: 'vigente' | 'variante'; reidi: Reidi | null; arquivoId: string; nome: string; revisao: string | null }

export interface Oportunidade {
  id: string; pasta: string; categoria: Categoria; codigo: string | null; tipo: string | null; cliente: string | null;
  empreendimento: string | null; criada_em: Date; pasta_raiz_id: string; pasta_raiz: string;
  arquivos: number; analisados: number; a_analisar: number; alterados_pendentes: number; fora_da_analise: number;
  apenas_nuvem: number; ultima_analise: Date | null; em_execucao: number; vigentes: VigenteResumo[];
  situacao_analise: SituacaoAnalise;
  /** Versões da planilha de custo encontradas, somando os escopos. */
  versoes_custo: number;
}
type LinhaOportunidade = Omit<Oportunidade, 'situacao_analise' | 'versoes_custo'>;

interface LinhaArquivoCusto {
  id: string; caminho: string; nome: string; extensao: string; tamanho: string; modificado_em: Date;
  revisao: string | null; estado: string;
}

@Injectable()
export class OportunidadesService {
  constructor(private readonly db: Db) {}

  async listar(): Promise<Oportunidade[]> {
    const r = await this.db.query<LinhaOportunidade>(`${LISTA_SQL} GROUP BY o.id, p.id ORDER BY o.codigo NULLS LAST, o.pasta`);
    return this.completar(r.rows);
  }

  async obter(id: string): Promise<Oportunidade> {
    if (!/^\d+$/.test(id)) throw new NotFoundException(`Oportunidade ${id} não encontrada`);
    const r = await this.db.query<LinhaOportunidade>(`${LISTA_SQL} AND o.id = $1 GROUP BY o.id, p.id`, [id]);
    if (!r.rows[0]) throw new NotFoundException(`Oportunidade ${id} não encontrada`);
    return (await this.completar(r.rows))[0];
  }

  /** Acrescenta a situação da análise e a contagem de versões da planilha de custo. */
  private async completar(linhas: LinhaOportunidade[]): Promise<Oportunidade[]> {
    const versoes = new Map<string, number>();
    if (linhas.length) {
      const cat = new Map(linhas.map((o) => [o.id, o.categoria]));
      const arqs = (await this.db.query<Pick<LinhaArquivoCusto, 'caminho' | 'nome' | 'tamanho'> & { oportunidade_id: string }>(
        `SELECT oportunidade_id, caminho, nome, tamanho FROM arquivo
         WHERE oportunidade_id = ANY($1::bigint[]) AND estado <> 'removido' AND extensao IN ('xlsm', 'xlsx', 'xls')`,
        [linhas.map((o) => o.id)],
      )).rows;
      for (const a of arqs) {
        if (this.escopoCandidato(a, cat.get(a.oportunidade_id)!) !== null) versoes.set(a.oportunidade_id, (versoes.get(a.oportunidade_id) ?? 0) + 1);
      }
    }
    return linhas.map((o) => ({ ...o, situacao_analise: situacaoAnalise(o), versoes_custo: versoes.get(o.id) ?? 0 }));
  }

  async arquivos(id: string, incluirRemovidos = false) {
    await this.obter(id);
    return (await this.db.query(
      `SELECT id, caminho, nome, extensao, tamanho::float8 AS tamanho, modificado_em, secao, remessa_data::text, revisao, estado, situacao,
              analisado_em, removido_em
       FROM arquivo WHERE oportunidade_id = $1 ${incluirRemovidos ? '' : "AND estado <> 'removido'"}
       ORDER BY secao NULLS FIRST, caminho`, [id],
    )).rows;
  }

  /**
   * Versões da planilha de custo por escopo (tarefa 1.8): planilhas da seção de estudo de custo com
   * "Calculo LT" no nome ou com o tamanho típico da planilha de custo, ordenadas pela modificação.
   * O sistema lista; quem indica a vigente é o orçamentista.
   */
  async estudoCusto(id: string) {
    const op = await this.obter(id);
    const linhas = (await this.db.query<LinhaArquivoCusto>(
      `SELECT id, caminho, nome, extensao, tamanho, modificado_em, revisao, estado FROM arquivo
       WHERE oportunidade_id = $1 AND estado <> 'removido' AND extensao IN ('xlsm', 'xlsx', 'xls')
       ORDER BY modificado_em DESC`, [id],
    )).rows;
    const escopos = new Map<string, unknown[]>();
    for (const l of linhas) {
      const escopo = this.escopoCandidato(l, op.categoria);
      if (escopo === null) continue;
      const pastas = l.caminho.split('/').slice(0, -1);
      const item = {
        id: l.id, caminho: l.caminho, nome: l.nome, tamanho: Number(l.tamanho), modificado_em: l.modificado_em,
        revisao: l.revisao, pasta: path.posix.dirname(l.caminho),
        superada: pastas.some((p) => SUPERADO_RE.test(p)), referencia: pastas.some((p) => SKIP_DIR_RE.test(p)),
      };
      if (!escopos.has(escopo)) escopos.set(escopo, []);
      escopos.get(escopo)!.push(item);
    }
    return {
      oportunidade: op,
      escopos: [...escopos.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
        .map(([escopo, versoes]) => ({ escopo, versoes, indicacao: op.vigentes.filter((v) => v.escopo === escopo) })),
    };
  }

  private escopoCandidato(l: Pick<LinhaArquivoCusto, 'caminho' | 'nome' | 'tamanho'>, categoria: Categoria): string | null {
    if (!CALC_EXT_RE.test(l.nome)) return null;
    const escopo = escopoCusto(l.caminho, categoria);
    if (escopo === null) return null;
    return /c[aá]lculo\s*lt/i.test(l.nome) || Number(l.tamanho) >= MIN_CALC_BYTES ? escopo : null;
  }

  /**
   * Grava a indicação do orçamentista para um escopo, substituindo a anterior: o arquivo vigente,
   * classificado com ou sem REIDI, e opcionalmente a variante com a outra classificação.
   */
  async indicarVigente(id: string, ind: IndicacaoVigente) {
    const op = await this.obter(id);
    const escopo = ind.escopo ?? '';
    const ids = [ind.vigente.arquivoId, ...(ind.variante ? [ind.variante.arquivoId] : [])];
    if (ind.variante) {
      if (ind.variante.arquivoId === ind.vigente.arquivoId) throw new BadRequestException('A variante deve ser outro arquivo.');
      if (!ind.vigente.reidi) throw new BadRequestException('Classifique o vigente como com ou sem REIDI antes de indicar a variante.');
      if (ind.variante.reidi === ind.vigente.reidi) throw new BadRequestException('A variante deve ter a outra classificação de REIDI.');
    }
    const arqs = (await this.db.query<LinhaArquivoCusto & { oportunidade_id: string }>(
      `SELECT id, oportunidade_id, caminho, nome, tamanho, estado FROM arquivo WHERE id = ANY($1::bigint[])`, [ids],
    )).rows;
    for (const aid of ids) {
      const a = arqs.find((x) => x.id === aid);
      if (!a || a.oportunidade_id !== op.id) throw new BadRequestException(`O arquivo ${aid} não pertence a esta oportunidade.`);
      if (a.estado === 'removido') throw new BadRequestException(`O arquivo ${a.nome} foi removido da pasta.`);
      if (this.escopoCandidato(a, op.categoria) !== escopo) {
        throw new BadRequestException(`O arquivo ${a.nome} não é uma planilha de custo do escopo "${escopo || 'único'}".`);
      }
    }
    await this.db.transacao(async (c) => {
      await c.query('DELETE FROM estudo_custo_vigente WHERE oportunidade_id = $1 AND escopo = $2', [op.id, escopo]);
      await c.query(
        `INSERT INTO estudo_custo_vigente (oportunidade_id, escopo, arquivo_id, papel, reidi) VALUES ($1, $2, $3, 'vigente', $4)`,
        [op.id, escopo, ind.vigente.arquivoId, ind.vigente.reidi],
      );
      if (ind.variante) {
        await c.query(
          `INSERT INTO estudo_custo_vigente (oportunidade_id, escopo, arquivo_id, papel, reidi) VALUES ($1, $2, $3, 'variante', $4)`,
          [op.id, escopo, ind.variante.arquivoId, ind.variante.reidi],
        );
      }
    });
    return this.estudoCusto(id);
  }

  /** Caminho absoluto do arquivo na pasta montada, sem sair dela. */
  async caminhoAbsoluto(arquivoId: string): Promise<{ absoluto: string; nome: string; extensao: string }> {
    if (!/^\d+$/.test(arquivoId)) throw new NotFoundException(`Arquivo ${arquivoId} não encontrado`);
    const r = (await this.db.query<{ raiz: string; pasta: string; caminho: string; nome: string; extensao: string; estado: string }>(
      `SELECT p.caminho AS raiz, o.pasta, a.caminho, a.nome, a.extensao, a.estado FROM arquivo a
       JOIN oportunidade o ON o.id = a.oportunidade_id JOIN pasta_raiz p ON p.id = o.pasta_raiz_id WHERE a.id = $1`, [arquivoId],
    )).rows[0];
    if (!r || r.estado === 'removido') throw new NotFoundException(`Arquivo ${arquivoId} não encontrado`);
    const raiz = path.resolve(r.raiz);
    const absoluto = path.resolve(raiz, r.pasta, ...r.caminho.split('/'));
    if (!absoluto.startsWith(raiz + path.sep)) throw new NotFoundException(`Arquivo ${arquivoId} não encontrado`);
    return { absoluto, nome: r.nome, extensao: r.extensao };
  }
}
