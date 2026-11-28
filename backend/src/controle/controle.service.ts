import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CONFIG, type Config } from '../config.js';
import { Db } from '../db/db.js';
import { escopoCusto } from '../inventario/caminho.js';
import { OportunidadesService } from '../inventario/oportunidades.service.js';
import { lerControle } from './leitura.js';
import { classificarResultado, ligar, ordemCronologica, revisaoVigente, type OportunidadeRegra } from './regras.js';

/** Nome do arquivo do Controle de Ofertas; a data do nome é opcional. */
export const NOME_CONTROLE_RE = /CONTROLE DE OFERTAS.*\.xlsx$/i;
const DATA_NOME_RE = /(\d{4})[.\-_](\d{2})[.\-_](\d{2})/;

const CAMPOS = ['ano', 'codigo_texto', 'codigo_numero', 'codigo_sufixo', 'area', 'cliente', 'projeto', 'data_entrega', 'data_entrega_texto',
  'ano_apresentacao', 'valor_estimado', 'valor_texto', 'observacao', 'situacao', 'filtro'] as const;

export interface RegistroLido {
  id: string; chave: string; ano: number; codigo_texto: string | null; codigo_numero: number | null; codigo_sufixo: string | null;
  area: string | null; cliente: string | null; projeto: string | null; data_entrega: string | null; data_entrega_texto: string | null;
  ano_apresentacao: number | null; valor_estimado: number | null; valor_texto: string | null; observacao: string | null;
  situacao: string | null; filtro: number | null; linha: number; origem: string; presente: boolean;
}

@Injectable()
export class ControleService {
  constructor(
    private readonly db: Db,
    private readonly oportunidades: OportunidadesService,
    @Inject(CONFIG) private readonly config: Pick<Config, 'pastaTemplates'>,
  ) {}

  /** Versões do Controle de Ofertas na pasta de templates, da mais recente para a mais antiga. */
  arquivosDisponiveis(): { nome: string; caminho: string; data_no_nome: string | null }[] {
    const pasta = this.config.pastaTemplates;
    if (!fs.existsSync(pasta)) return [];
    return fs.readdirSync(pasta).filter((n) => NOME_CONTROLE_RE.test(n) && !n.startsWith('~$'))
      .map((n) => { const m = DATA_NOME_RE.exec(n); return { nome: n, caminho: path.join(pasta, n), data_no_nome: m ? `${m[1]}-${m[2]}-${m[3]}` : null }; })
      .sort((a, b) => (b.data_no_nome ?? '').localeCompare(a.data_no_nome ?? '') || b.nome.localeCompare(a.nome));
  }

  /**
   * Importa o arquivo indicado (ou o mais recente da pasta de templates), só para leitura. Registros com a mesma
   * chave são atualizados; os que não aparecem mais ficam marcados como ausentes.
   */
  async importar(caminho?: string) {
    const alvo = caminho?.trim() || this.arquivosDisponiveis()[0]?.caminho;
    if (!alvo) throw new BadRequestException(`Nenhum Controle de Ofertas encontrado em ${this.config.pastaTemplates}; informe o caminho do arquivo.`);
    if (!path.isAbsolute(alvo)) throw new BadRequestException('Informe o caminho absoluto do arquivo.');
    await this.verificarPastaPermitida(alvo);
    const st = fs.statSync(alvo, { throwIfNoEntry: false });
    if (!st?.isFile()) throw new BadRequestException(`O arquivo ${alvo} não existe.`);
    const nome = path.basename(alvo);
    const conteudo = new Uint8Array(fs.readFileSync(alvo, { flag: 'r' }));
    const hash = createHash('sha256').update(conteudo).digest('hex');
    let leitura;
    try { leitura = lerControle(conteudo, nome); } catch (e) { throw new BadRequestException((e as Error).message); }
    const depois = fs.statSync(alvo);
    if (depois.mtimeMs !== st.mtimeMs || depois.size !== st.size) throw new BadRequestException('O arquivo mudou durante a leitura; importe de novo.');
    const dn = DATA_NOME_RE.exec(nome);

    return this.db.transacao(async (c) => {
      const imp = (await c.query<{ id: string }>(
        `INSERT INTO controle_importacao (arquivo_nome, arquivo_caminho, arquivo_tamanho, arquivo_modificado_em, arquivo_hash, data_no_nome,
                                          registros, novos, atualizados, inalterados, ausentes, colunas, cabecalhos_repetidos)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 0, 0, 0, $8, $9) RETURNING id`,
        [nome, alvo, st.size, st.mtime, hash, dn ? `${dn[1]}-${dn[2]}-${dn[3]}` : null, leitura.registros.length,
          JSON.stringify(leitura.colunas), JSON.stringify(leitura.cabecalhosRepetidos)],
      )).rows[0].id;
      const atuais = new Map((await c.query<Record<string, unknown> & { chave: string }>(
        `SELECT chave, ${CAMPOS.join(', ')}, data_entrega::text AS data_entrega FROM controle_registro`)).rows.map((r) => [r.chave, r]));
      let novos = 0, atualizados = 0, inalterados = 0;
      for (const r of leitura.registros) {
        const a = atuais.get(r.chave);
        if (!a) novos++;
        else if (CAMPOS.some((k) => (a[k] ?? null) !== (r[k] ?? null))) atualizados++;
        else inalterados++;
      }
      for (let i = 0; i < leitura.registros.length; i += 1000) {
        await c.query(
          `INSERT INTO controle_registro (chave, ${CAMPOS.join(', ')}, linha, origem, importacao_id)
           SELECT chave, ${CAMPOS.join(', ')}, linha, origem, $2 FROM jsonb_to_recordset($1::jsonb) AS x(
             chave text, ano int, codigo_texto text, codigo_numero int, codigo_sufixo text, area text, cliente text, projeto text,
             data_entrega date, data_entrega_texto text, ano_apresentacao int, valor_estimado float8, valor_texto text, observacao text,
             situacao text, filtro int, linha int, origem text)
           ON CONFLICT (chave) DO UPDATE SET ${CAMPOS.map((k) => `${k} = EXCLUDED.${k}`).join(', ')}, linha = EXCLUDED.linha,
             origem = EXCLUDED.origem, importacao_id = EXCLUDED.importacao_id, presente = true,
             atualizado_em = CASE WHEN (${CAMPOS.map((k) => `controle_registro.${k}`).join(', ')}) IS DISTINCT FROM (${CAMPOS.map((k) => `EXCLUDED.${k}`).join(', ')})
                                  THEN now() ELSE controle_registro.atualizado_em END`,
          [JSON.stringify(leitura.registros.slice(i, i + 1000)), imp],
        );
      }
      const aus = await c.query(`UPDATE controle_registro SET presente = false, atualizado_em = now() WHERE importacao_id <> $1 AND presente`, [imp]);
      await c.query(`UPDATE controle_importacao SET novos = $2, atualizados = $3, inalterados = $4, ausentes = $5 WHERE id = $1`,
        [imp, novos, atualizados, inalterados, aus.rowCount ?? 0]);
      return {
        importacao: { id: imp, arquivo: nome, registros: leitura.registros.length, novos, atualizados, inalterados, ausentes: aus.rowCount ?? 0 },
        colunas: leitura.colunas, linhaCabecalho: leitura.linhaCabecalho, cabecalhosRepetidos: leitura.cabecalhosRepetidos,
      };
    });
  }

  /** Só lê arquivos da pasta de templates ou de uma pasta raiz registrada (montadas como somente leitura). */
  private async verificarPastaPermitida(alvo: string): Promise<void> {
    const raizes = (await this.db.query<{ caminho: string }>('SELECT caminho FROM pasta_raiz')).rows.map((r) => r.caminho);
    const abs = path.resolve(alvo);
    const dentro = [this.config.pastaTemplates, ...raizes].some((p) => { const b = path.resolve(p); return abs.startsWith(b + path.sep); });
    if (!dentro) throw new BadRequestException(`O arquivo precisa estar na pasta de templates (${this.config.pastaTemplates}) ou numa pasta raiz registrada.`);
  }

  async importacoes() {
    return (await this.db.query(`SELECT * FROM controle_importacao ORDER BY id DESC LIMIT 50`)).rows;
  }

  private async registros(): Promise<RegistroLido[]> {
    return (await this.db.query<RegistroLido>(
      `SELECT id, chave, ${CAMPOS.filter((k) => k !== 'data_entrega').join(', ')}, data_entrega::text AS data_entrega, linha, origem, presente
       FROM controle_registro WHERE presente ORDER BY id`)).rows;
  }

  /** Oportunidades do inventário com os lotes (escopos) dos estudos de leilão. */
  private async oportunidadesRegra(): Promise<OportunidadeRegra[]> {
    const ops = await this.oportunidades.listar();
    const leiloes = ops.filter((o) => o.categoria === 'estudo_leilao').map((o) => o.id);
    const escopos = new Map<string, Set<string>>();
    if (leiloes.length) {
      const arqs = (await this.db.query<{ oportunidade_id: string; caminho: string }>(
        `SELECT oportunidade_id, caminho FROM arquivo WHERE oportunidade_id = ANY($1::bigint[]) AND estado <> 'removido'`, [leiloes])).rows;
      for (const a of arqs) {
        const e = escopoCusto(a.caminho, 'estudo_leilao');
        if (!e) continue;
        if (!escopos.has(a.oportunidade_id)) escopos.set(a.oportunidade_id, new Set());
        escopos.get(a.oportunidade_id)!.add(e);
      }
    }
    return ops.map((o) => ({ id: o.id, pasta: o.pasta, categoria: o.categoria, codigo: o.codigo, escopos: [...(escopos.get(o.id) ?? [])].sort() }));
  }

  private async ligacoes() {
    const [regs, ops] = await Promise.all([this.registros(), this.oportunidadesRegra()]);
    return { regs, ops, ...ligar(regs, ops) };
  }

  /** Histórico de revisões, revisão vigente e resultado de uma oportunidade (por lote, nos estudos de leilão). */
  async situacao(oportunidadeId: string) {
    const op = await this.oportunidades.obter(oportunidadeId);
    const { regs, ops, ligacoes, ambiguos, lotesSemRegistro } = await this.ligacoes();
    const ultima = (await this.db.query(`SELECT id, arquivo_nome, importada_em, registros FROM controle_importacao ORDER BY id DESC LIMIT 1`)).rows[0] ?? null;
    const doOp = regs.filter((r) => ligacoes.get(r.id)?.oportunidadeId === op.id);
    const lotes = op.categoria === 'estudo_leilao' ? ops.find((o) => o.id === op.id)!.escopos : [''];
    const escopos = [...new Set([...lotes, ...doOp.map((r) => ligacoes.get(r.id)!.escopo)])];
    return {
      oportunidade: { id: op.id, pasta: op.pasta, codigo: op.codigo, categoria: op.categoria },
      importacao: ultima,
      escopos: escopos.map((escopo) => {
        const lista = doOp.filter((r) => ligacoes.get(r.id)!.escopo === escopo).sort(ordemCronologica);
        const { vigente, aviso } = revisaoVigente(lista);
        const amb = ambiguos.find((a) => a.oportunidadeId === op.id && a.escopo === escopo);
        const semRegistro = lotesSemRegistro.some((l) => l.oportunidadeId === op.id && l.escopo === escopo);
        return {
          escopo,
          codigos: [...new Set(lista.map((r) => `${r.ano}-${r.codigo_texto}`))],
          revisoes: lista,
          vigente,
          resultado: vigente ? classificarResultado(vigente.situacao) : null,
          aviso,
          ambiguo: amb ? { codigos: amb.codigos } : null,
          sem_registro: semRegistro || (!lista.length && !amb),
        };
      }),
    };
  }

  /** Registros que não ligam a nenhuma oportunidade, com filtro opcional por ano. */
  async semOportunidade(ano?: number) {
    const { regs, ligacoes, ambiguos } = await this.ligacoes();
    const lista = regs.filter((r) => !ligacoes.has(r.id) && (ano == null || r.ano === ano)).sort((a, b) => b.ano - a.ano || ordemCronologica(a, b));
    return { total: lista.length, ambiguos, registros: lista };
  }

  async registro(id: string) {
    if (!/^\d+$/.test(id)) throw new NotFoundException(`Registro ${id} não encontrado`);
    const r = (await this.db.query(`SELECT * FROM controle_registro WHERE id = $1`, [id])).rows[0];
    if (!r) throw new NotFoundException(`Registro ${id} não encontrado`);
    return r;
  }
}
