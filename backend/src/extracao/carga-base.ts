// Carga inicial, feita uma única vez, a partir de BASE/base.json (add-cost-workbook-extraction, tarefa 3.1).
// Cada oferta vira uma extração de origem 'base.json', com os registros dos blocos ofertas, linhas, histogramas,
// producao e solos como vieram da base (o bloco fin, dentro de producao, é descartado). Quando a planilha vigente
// da mesma oportunidade e escopo é extraída, a extração da planilha substitui a da carga inicial.
// Uso: node backend/dist/extracao/carga-base.js <caminho do base.json>   (com DATABASE_URL definida)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Db, type Executor } from '../db/db.js';
import { migrar } from '../db/migrar.js';

interface OfertaBase { key: string; arq?: string; caminho?: string; mtime?: string | number; st?: string; ok?: boolean; [k: string]: unknown }
interface RegistroBase { key: string; lt?: number; [k: string]: unknown }
export interface Base {
  gerado_em?: string;
  ofertas: OfertaBase[];
  linhas?: RegistroBase[];
  histogramas?: RegistroBase[];
  producao?: RegistroBase[];
  solos?: RegistroBase[];
}

export interface ResultadoCarga {
  ofertas: number; linhas: number; histogramas: number; producao: number; solos: number;
  /** Ofertas ligadas a uma oportunidade já inventariada. */
  ligadas: number;
  /** Ofertas com planilha já extraída, marcadas de imediato como substituídas. */
  substituidas: number;
  comErroDeCalculo: number;
  semOferta: string[];
}

/** Pasta e escopo a partir da chave "pasta[/escopo]|arquivo normalizado". */
export function pastaEEscopo(key: string): { pasta: string; escopo: string } {
  const [pastaEscopo] = key.split('|');
  const [pasta, ...resto] = pastaEscopo.split('/');
  return { pasta: pasta.trim(), escopo: resto.join('/').trim() };
}

const dataBase = (v: unknown): string | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString();
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v;
  return null;
};

/** A carga já foi feita? Devolve a data, ou null. */
export async function cargaFeita(ex: Executor): Promise<Date | null> {
  const r = await ex.query<{ em: Date | null }>(`SELECT min(iniciada_em) AS em FROM extracao WHERE origem = 'base.json'`);
  return r.rows[0]?.em ?? null;
}

export async function carregarBase(db: Db, base: Base): Promise<ResultadoCarga> {
  if (!Array.isArray(base.ofertas)) throw new Error('O arquivo não tem o bloco "ofertas" do base.json');
  const feita = await cargaFeita(db);
  if (feita) throw new Error(`A carga inicial do base.json já foi feita em ${feita.toISOString().slice(0, 10)}; ela é única.`);
  const res: ResultadoCarga = { ofertas: 0, linhas: 0, histogramas: 0, producao: 0, solos: 0, ligadas: 0, substituidas: 0, comErroDeCalculo: 0, semOferta: [] };
  await db.transacao(async (c) => {
    const ids = new Map<string, number>();
    for (const o of base.ofertas) {
      const { pasta, escopo } = pastaEEscopo(o.key);
      const op = (await c.query<{ id: string }>('SELECT id FROM oportunidade WHERE pasta = $1 AND removida_em IS NULL ORDER BY id LIMIT 1', [pasta])).rows[0];
      const erro = o.ok === false || (typeof o.st === 'string' && o.st !== 'OK');
      const id = (await c.query<{ id: string }>(
        `INSERT INTO extracao (origem, oportunidade_id, pasta, escopo, arquivo_nome, arquivo_caminho, arquivo_modificado_em, situacao,
                               base_chave, base_erro_calculo, concluida_em, resumo)
         VALUES ('base.json', $1, $2, $3, $4, $5, $6, 'concluida', $7, $8, now(), $9) RETURNING id`,
        [op?.id ?? null, pasta, escopo, o.arq ?? '', o.caminho ?? null, dataBase(o.mtime), o.key, erro,
          JSON.stringify({ situacao_base: o.st ?? null, gerado_em: base.gerado_em ?? null })],
      )).rows[0].id;
      ids.set(o.key, Number(id));
      res.ofertas++;
      if (op) res.ligadas++;
      if (erro) res.comErroDeCalculo++;
    }
    const registros: { extracao_id: number; bloco: string; indice: number; linha: number | null; dados: unknown }[] =
      base.ofertas.map((o, i) => ({ extracao_id: ids.get(o.key)!, bloco: 'ofertas', indice: i, linha: null, dados: o }));
    for (const bloco of ['linhas', 'histogramas', 'producao', 'solos'] as const) {
      const porOferta = new Map<string, number>();
      (base[bloco] ?? []).forEach((r, i) => {
        const ext = ids.get(r.key);
        if (ext == null) { res.semOferta.push(`${bloco}[${i}] ${r.key}`); return; }
        // linhas não traz o número da LT: vale a ordem dentro da oferta.
        const ordem = (porOferta.get(r.key) ?? 0) + 1;
        porOferta.set(r.key, ordem);
        const dados = { ...r };
        if (bloco === 'producao') { delete dados.fin; delete dados.d0; }
        registros.push({ extracao_id: ext, bloco, indice: i, linha: typeof r.lt === 'number' ? r.lt : bloco === 'linhas' ? ordem : null, dados });
        res[bloco]++;
      });
    }
    for (let i = 0; i < registros.length; i += 1000) {
      await c.query(
        `INSERT INTO carga_inicial_registro (extracao_id, bloco, indice, linha, dados)
         SELECT extracao_id, bloco, indice, linha, dados FROM jsonb_to_recordset($1::jsonb) AS x(extracao_id bigint, bloco text, indice int, linha int, dados jsonb)`,
        [JSON.stringify(registros.slice(i, i + 1000))],
      );
    }
    // Ofertas cuja planilha vigente já foi extraída: a extração prevalece.
    const sub = await c.query(
      `UPDATE extracao b SET situacao = 'substituida', substituida_por = p.id, substituida_em = now()
       FROM (SELECT DISTINCT ON (pasta, escopo) id, pasta, escopo FROM extracao
             WHERE origem = 'planilha' AND situacao = 'concluida' ORDER BY pasta, escopo, concluida_em DESC) p
       WHERE b.origem = 'base.json' AND b.situacao = 'concluida' AND b.pasta = p.pasta AND b.escopo = p.escopo`,
    );
    res.substituidas = sub.rowCount ?? 0;
  });
  return res;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arq = process.argv[2];
  const url = process.env.DATABASE_URL;
  if (!arq || !url) {
    console.error('Uso: DATABASE_URL=… node backend/dist/extracao/carga-base.js <caminho do base.json>');
    process.exit(2);
  }
  const db = new Db({ databaseUrl: url });
  migrar(db.pool, undefined, () => undefined)
    .then(() => carregarBase(db, JSON.parse(fs.readFileSync(arq, 'utf8')) as Base))
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((e) => { console.error((e as Error).message); process.exitCode = 1; })
    .finally(() => db.onModuleDestroy());
}
