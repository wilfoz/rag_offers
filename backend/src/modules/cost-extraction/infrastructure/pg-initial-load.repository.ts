import { Database, insertRows } from '../../../shared/database/database.js';
import type { InitialLoadRepository } from '../application/ports.js';
import { BASE_BLOCKS, baseDate, folderAndScope, hasCalcError, withoutFin, type BaseFile, type InitialLoadResult } from '../domain/initial-load.js';

const RESULT_KEY: Record<(typeof BASE_BLOCKS)[number], 'lines' | 'histograms' | 'production' | 'soils'> =
  { linhas: 'lines', histogramas: 'histograms', producao: 'production', solos: 'soils' };

/**
 * Cada oferta vira uma extração de origem 'base_json', com os registros dos blocos ofertas, linhas, histogramas,
 * producao e solos como vieram da base. Ofertas cuja planilha vigente já foi extraída ficam substituídas de imediato.
 */
export class PgInitialLoadRepository implements InitialLoadRepository {
  constructor(private readonly db: Database) {}

  async loadedAt(): Promise<Date | null> {
    return (await this.db.query<{ at: Date | null }>(`SELECT min(started_at) AS at FROM extraction WHERE source = 'base_json'`)).rows[0]?.at ?? null;
  }

  async load(base: BaseFile): Promise<InitialLoadResult> {
    const res: InitialLoadResult = { offers: 0, lines: 0, histograms: 0, production: 0, soils: 0, linked: 0, superseded: 0, withCalcError: 0, withoutOffer: [] };
    await this.db.transaction(async (c) => {
      const ids = new Map<string, number>();
      for (const o of base.ofertas) {
        const { folder, scope } = folderAndScope(o.key);
        const opp = (await c.query<{ id: string }>('SELECT id FROM opportunity WHERE folder = $1 AND removed_at IS NULL ORDER BY id LIMIT 1', [folder])).rows[0];
        const calcError = hasCalcError(o);
        const id = (await c.query<{ id: string }>(
          `INSERT INTO extraction (source, opportunity_id, folder, scope, file_name, file_path, file_modified_at, status, base_key, base_calc_error, finished_at, summary)
           VALUES ('base_json', $1, $2, $3, $4, $5, $6, 'completed', $7, $8, now(), $9) RETURNING id`,
          [opp?.id ?? null, folder, scope, o.arq ?? '', o.caminho ?? null, baseDate(o.mtime), o.key, calcError,
            JSON.stringify({ baseStatus: o.st ?? null, generatedAt: base.gerado_em ?? null })],
        )).rows[0].id;
        ids.set(o.key, Number(id));
        res.offers++;
        if (opp) res.linked++;
        if (calcError) res.withCalcError++;
      }
      const records: { extraction_id: number; block: string; position: number; line: number | null; data: unknown }[] =
        base.ofertas.map((o, i) => ({ extraction_id: ids.get(o.key)!, block: 'ofertas', position: i, line: null, data: o }));
      for (const block of BASE_BLOCKS) {
        const perOffer = new Map<string, number>();
        (base[block] ?? []).forEach((r, i) => {
          const extractionId = ids.get(r.key);
          if (extractionId == null) { res.withoutOffer.push(`${block}[${i}] ${r.key}`); return; }
          // linhas não traz o número da LT: vale a ordem dentro da oferta.
          const order = (perOffer.get(r.key) ?? 0) + 1;
          perOffer.set(r.key, order);
          records.push({ extraction_id: extractionId, block, position: i, line: typeof r.lt === 'number' ? r.lt : block === 'linhas' ? order : null, data: block === 'producao' ? withoutFin(r) : r });
          res[RESULT_KEY[block]]++;
        });
      }
      await insertRows(c, 'initial_load_record', { extraction_id: 'bigint', block: 'text', position: 'int', line: 'int', data: 'jsonb' }, records, 1000);
      const sup = await c.query(
        `UPDATE extraction b SET status = 'superseded', superseded_by = p.id, superseded_at = now()
         FROM (SELECT DISTINCT ON (folder, scope) id, folder, scope FROM extraction
               WHERE source = 'workbook' AND status = 'completed' ORDER BY folder, scope, finished_at DESC) p
         WHERE b.source = 'base_json' AND b.status = 'completed' AND b.folder = p.folder AND b.scope = p.scope`,
      );
      res.superseded = sup.rowCount ?? 0;
    });
    return res;
  }
}
