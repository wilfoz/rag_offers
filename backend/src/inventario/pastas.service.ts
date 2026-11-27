import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.js';
import { Fila, type Tarefa } from '../fila/fila.js';
import { chaveInventario, TAREFA_INVENTARIO } from './tipos-tarefa.js';

export interface PastaRaiz {
  id: string;
  caminho: string;
  nome: string;
  somente_leitura: boolean;
  registrada_em: Date;
}

/** Valida que o caminho existe, é uma pasta e pode ser lido (tarefa 3.1). Devolve o motivo da recusa, ou null. */
export async function motivoRecusa(caminho: string): Promise<string | null> {
  if (!caminho.trim()) return 'Informe o caminho da pasta.';
  if (!path.isAbsolute(caminho)) return `O caminho "${caminho}" não é absoluto.`;
  let st;
  try {
    st = await fs.stat(caminho);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return `A pasta "${caminho}" não existe.`;
    if (code === 'EACCES' || code === 'EPERM') return `Sem permissão para acessar "${caminho}".`;
    return `Não foi possível acessar "${caminho}" (${code ?? e}).`;
  }
  if (!st.isDirectory()) return `"${caminho}" é um arquivo, não uma pasta.`;
  try {
    await fs.access(caminho, constants.R_OK | constants.X_OK);
    await fs.readdir(caminho);
  } catch (e) {
    return `A pasta "${caminho}" não pode ser lida (${(e as NodeJS.ErrnoException).code ?? e}).`;
  }
  return null;
}

async function gravavel(caminho: string): Promise<boolean> {
  try {
    await fs.access(caminho, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class PastasService {
  constructor(private readonly db: Db, private readonly fila: Fila) {}

  /**
   * Registra a pasta raiz e inicia o inventário. A pasta é só lida: o sistema não cria,
   * altera nem apaga nada nela. Se já estava registrada, apenas inicia um novo inventário.
   */
  async registrar(caminhoInformado: string): Promise<{ pasta: PastaRaiz; tarefa: Tarefa; jaRegistrada: boolean }> {
    const caminho = caminhoInformado.trim().replace(/[\\/]+$/, '') || caminhoInformado.trim();
    const motivo = await motivoRecusa(caminho);
    if (motivo) throw new BadRequestException(motivo);
    const ins = await this.db.query<PastaRaiz>(
      `INSERT INTO pasta_raiz (caminho, nome, somente_leitura) VALUES ($1, $2, $3)
       ON CONFLICT (caminho) DO NOTHING RETURNING *`,
      [caminho, path.basename(caminho), !(await gravavel(caminho))],
    );
    const pasta = ins.rows[0] ?? (await this.db.query<PastaRaiz>('SELECT * FROM pasta_raiz WHERE caminho = $1', [caminho])).rows[0];
    const { tarefa } = await this.inventariar(pasta.id);
    return { pasta, tarefa, jaRegistrada: !ins.rows[0] };
  }

  /** Põe um inventário na fila; se já houver um pendente ou em execução para a pasta, devolve esse. */
  async inventariar(pastaRaizId: string): Promise<{ tarefa: Tarefa; criada: boolean }> {
    await this.obter(pastaRaizId);
    return this.fila.enfileirar(TAREFA_INVENTARIO, { pastaRaizId }, { chave: chaveInventario(pastaRaizId), maxTentativas: 2 });
  }

  async obter(id: string): Promise<PastaRaiz> {
    if (!/^\d+$/.test(id)) throw new NotFoundException(`Pasta ${id} não encontrada`);
    const r = await this.db.query<PastaRaiz>('SELECT * FROM pasta_raiz WHERE id = $1', [id]);
    if (!r.rows[0]) throw new NotFoundException(`Pasta ${id} não encontrada`);
    return r.rows[0];
  }

  /** Pastas registradas com o último inventário concluído e o inventário em andamento, se houver. */
  async listar() {
    const r = await this.db.query(
      `SELECT p.*,
         (SELECT row_to_json(i) FROM inventario i WHERE i.pasta_raiz_id = p.id AND i.situacao = 'concluido'
           ORDER BY i.id DESC LIMIT 1) AS ultimo_inventario,
         (SELECT row_to_json(t) FROM (SELECT id, situacao, tentativas, erro, criada_em, iniciada_em FROM tarefa
           WHERE chave = 'inventario:pasta:' || p.id ORDER BY id DESC LIMIT 1) t) AS ultima_tarefa,
         (SELECT count(*) FROM oportunidade o WHERE o.pasta_raiz_id = p.id AND o.removida_em IS NULL)::int AS oportunidades
       FROM pasta_raiz p ORDER BY p.id`,
    );
    return r.rows;
  }

  async historico(id: string) {
    await this.obter(id);
    return (await this.db.query('SELECT * FROM inventario WHERE pasta_raiz_id = $1 ORDER BY id DESC LIMIT 50', [id])).rows;
  }
}
