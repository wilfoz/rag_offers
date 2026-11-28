import fs from 'node:fs/promises';
import { BadRequestException, Injectable } from '@nestjs/common';
import { carregarMapa, extrairPlanilha, type MapaExtracao } from '@rag-ofertas/planilhas';
import { Db } from '../db/db.js';
import { Fila } from '../fila/fila.js';
import { OportunidadesService } from '../inventario/oportunidades.service.js';
import { gravarExtracao } from './persistencia.js';
import { resumirExtracao, type ResumoConferencia } from './resumo.js';
import { chaveExtracao, TAREFA_EXTRACAO, type CargaExtracao } from './tipos-tarefa.js';

/** Extração como a tela Planilha vigente a recebe. */
export interface ExtracaoConferida {
  id: string; situacao: string; arquivo_id: string; arquivo_nome: string; arquivo_caminho: string | null; arquivo_tamanho: number;
  arquivo_modificado_em: Date; mapa_versao: string; iniciada_em: Date; concluida_em: Date | null; duracao_ms: number | null;
  erro: string | null; modo_calculo: string | null; abas_no_arquivo: number | null; resumo: ResumoConferencia | null;
}

export interface ResultadoExtracao {
  extracaoId: string;
  /** Verdadeiro quando a mesma versão do arquivo e do mapa já estava extraída. */
  reaproveitada: boolean;
  linhas?: number;
  ocorrencias?: number;
}

@Injectable()
export class ExtracaoService {
  private mapa: MapaExtracao | null = null;

  constructor(
    private readonly db: Db,
    private readonly fila: Fila,
    private readonly oportunidades: OportunidadesService,
  ) {}

  private obterMapa(): MapaExtracao {
    this.mapa ??= carregarMapa();
    return this.mapa;
  }

  /** Põe na fila a extração da planilha vigente do escopo. `forcar` refaz mesmo uma versão já extraída. */
  async solicitar(oportunidadeId: string, escopo = '', forcar = false) {
    const op = await this.oportunidades.obter(oportunidadeId);
    const v = op.vigentes.find((x) => x.escopo === escopo && x.papel === 'vigente');
    if (!v) throw new BadRequestException(`Indique a planilha vigente${escopo ? ` do escopo "${escopo}"` : ''} antes de extrair.`);
    const carga: CargaExtracao = { oportunidadeId: op.id, escopo, arquivoId: v.arquivoId, forcar };
    const { tarefa, criada } = await this.fila.enfileirar(TAREFA_EXTRACAO, carga, { chave: chaveExtracao(v.arquivoId), maxTentativas: 2 });
    return { tarefa: { id: tarefa.id, situacao: tarefa.situacao }, criada };
  }

  /** Executor da tarefa: lê a planilha (somente leitura), grava a extração e substitui a carga inicial. */
  async executar(carga: CargaExtracao, tarefaId?: string): Promise<ResultadoExtracao> {
    const op = await this.oportunidades.obter(carga.oportunidadeId);
    const arq = await this.oportunidades.caminhoAbsoluto(carga.arquivoId);
    const reg = (await this.db.query<{ caminho: string; hash: string | null }>('SELECT caminho, hash FROM arquivo WHERE id = $1', [carga.arquivoId])).rows[0];
    const st = await fs.stat(arq.absoluto);
    const mapa = this.obterMapa();
    const versao = [carga.arquivoId, st.mtime, st.size, mapa.versao] as const;
    if (tarefaId) {
      await this.db.query(`UPDATE extracao SET situacao = 'falhou', erro = 'Extração interrompida', concluida_em = now() WHERE tarefa_id = $1 AND situacao = 'em_andamento'`, [tarefaId]);
    }
    const existente = (await this.db.query<{ id: string }>(
      `SELECT id FROM extracao WHERE origem = 'planilha' AND situacao = 'concluida'
         AND arquivo_id = $1 AND arquivo_modificado_em = $2 AND arquivo_tamanho = $3 AND mapa_versao = $4`, [...versao],
    )).rows[0];
    if (existente && !carga.forcar) return { extracaoId: existente.id, reaproveitada: true };

    const id = (await this.db.query<{ id: string }>(
      `INSERT INTO extracao (origem, oportunidade_id, pasta, escopo, arquivo_id, arquivo_nome, arquivo_caminho, arquivo_tamanho,
                             arquivo_modificado_em, arquivo_hash, mapa_versao, tarefa_id, situacao)
       VALUES ('planilha', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'em_andamento') RETURNING id`,
      [op.id, op.pasta, carga.escopo, carga.arquivoId, arq.nome, reg?.caminho ?? null, st.size, st.mtime, reg?.hash ?? null, mapa.versao, tarefaId ?? null],
    )).rows[0].id;
    try {
      const pasta = { cliente: op.cliente, codigo: op.codigo, categoria: op.categoria };
      const x = extrairPlanilha(arq.absoluto, { mapa, pasta });
      const depois = await fs.stat(arq.absoluto);
      if (depois.mtimeMs !== st.mtimeMs || depois.size !== st.size) throw new Error('O arquivo mudou durante a leitura; extraia de novo.');
      const resumo = resumirExtracao(x, !!op.cliente || op.categoria === 'estudo_leilao');
      await this.db.transacao(async (c) => {
        await gravarExtracao(c, id, x);
        // Extração refeita da mesma versão: a anterior fica no histórico como substituída.
        await c.query(
          `UPDATE extracao SET situacao = 'substituida', substituida_por = $1, substituida_em = now()
           WHERE id <> $1 AND origem = 'planilha' AND situacao = 'concluida'
             AND arquivo_id = $2 AND arquivo_modificado_em = $3 AND arquivo_tamanho = $4 AND mapa_versao = $5`, [id, ...versao],
        );
        await c.query(
          `UPDATE extracao SET situacao = 'concluida', concluida_em = now(), duracao_ms = $2, modo_calculo = $3, abas_no_arquivo = $4,
                  abas = $5, resumo = $6, erro = NULL
           WHERE id = $1`,
          [id, x.duracaoMs, x.modoCalculo, x.abasNoArquivo, JSON.stringify(x.abas), JSON.stringify(resumo)],
        );
        // A planilha vigente extraída substitui a carga inicial da mesma oportunidade e escopo.
        await c.query(
          `UPDATE extracao SET situacao = 'substituida', substituida_por = $1, substituida_em = now(), oportunidade_id = coalesce(oportunidade_id, $4)
           WHERE origem = 'base.json' AND situacao = 'concluida' AND pasta = $2 AND escopo = $3`, [id, op.pasta, carga.escopo, op.id],
        );
      });
      return { extracaoId: id, reaproveitada: false, linhas: x.linhas.length, ocorrencias: x.ocorrencias.length };
    } catch (e) {
      await this.db.query(`UPDATE extracao SET situacao = 'falhou', erro = $2, concluida_em = now() WHERE id = $1`, [id, (e as Error).message]);
      throw e;
    }
  }

  /**
   * Conferência da extração do escopo (tela Planilha vigente): a última extração da planilha vigente, se ela
   * corresponde à versão atual do arquivo, a tarefa em andamento e a situação da carga inicial.
   */
  async conferencia(oportunidadeId: string, escopo = '') {
    const op = await this.oportunidades.obter(oportunidadeId);
    const v = op.vigentes.find((x) => x.escopo === escopo && x.papel === 'vigente') ?? null;
    const arquivo = v ? (await this.db.query<{ modificado_em: Date; tamanho: string }>('SELECT modificado_em, tamanho FROM arquivo WHERE id = $1', [v.arquivoId])).rows[0] : null;
    const ultima = v ? (await this.db.query<ExtracaoConferida>(
      `SELECT id, situacao, arquivo_id::text, arquivo_nome, arquivo_caminho, arquivo_tamanho::float8 AS arquivo_tamanho, arquivo_modificado_em,
              mapa_versao, iniciada_em, concluida_em, duracao_ms, erro, modo_calculo, abas_no_arquivo, resumo
       FROM extracao WHERE origem = 'planilha' AND oportunidade_id = $1 AND escopo = $2 AND arquivo_id = $3 AND situacao <> 'substituida'
       ORDER BY iniciada_em DESC, id DESC LIMIT 1`, [op.id, escopo, v.arquivoId],
    )).rows[0] ?? null : null;
    const concluida = v ? (await this.db.query<{ id: string }>(
      `SELECT id FROM extracao WHERE origem = 'planilha' AND oportunidade_id = $1 AND escopo = $2 AND arquivo_id = $3 AND situacao = 'concluida'
       ORDER BY concluida_em DESC LIMIT 1`, [op.id, escopo, v.arquivoId],
    )).rows[0] ?? null : null;
    const tarefa = v ? (await this.db.query(
      `SELECT id, situacao, tentativas, erro, criada_em, iniciada_em FROM tarefa WHERE chave = $1 ORDER BY id DESC LIMIT 1`, [chaveExtracao(v.arquivoId)],
    )).rows[0] ?? null : null;
    const ocorrencias = concluida ? (await this.db.query(
      `SELECT tipo, aba, celula, detalhe, esperado, encontrado FROM extracao_ocorrencia WHERE extracao_id = $1
       ORDER BY CASE tipo WHEN 'identificacao_divergente' THEN 0 WHEN 'extensao_divergente' THEN 1 WHEN 'aba_ausente' THEN 2
                           WHEN 'erro_formula' THEN 3 WHEN 'posicao_divergente' THEN 4 ELSE 5 END, id LIMIT 300`, [concluida.id],
    )).rows : [];
    const carga = (await this.db.query(
      `SELECT id, situacao, arquivo_nome, base_erro_calculo, substituida_por, substituida_em, iniciada_em
       FROM extracao WHERE origem = 'base.json' AND pasta = $1 AND escopo = $2 ORDER BY id`, [op.pasta, escopo],
    )).rows;
    const historico = (await this.db.query(
      `SELECT id, situacao, arquivo_nome, arquivo_modificado_em, mapa_versao, iniciada_em, concluida_em, erro
       FROM extracao WHERE origem = 'planilha' AND oportunidade_id = $1 AND escopo = $2 ORDER BY iniciada_em DESC, id DESC LIMIT 20`, [op.id, escopo],
    )).rows;
    const atual = !!(ultima && arquivo && ultima.situacao === 'concluida'
      && new Date(ultima.arquivo_modificado_em).getTime() === new Date(arquivo.modificado_em).getTime()
      && Number(ultima.arquivo_tamanho) === Number(arquivo.tamanho));
    return { escopo, vigente: v, extracao: ultima ? { ...ultima, atual } : null, tarefa, ocorrencias, carga_inicial: carga, historico };
  }
}
