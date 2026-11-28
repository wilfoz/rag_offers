import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { ImportMeta, OfferControlRepository, StoredRecord } from '../application/ports.js';
import { COMPARED_FIELDS, type OfferControlRecord } from '../domain/offer-control-record.js';

/** Campo da entidade → coluna. */
const COLUMN: Record<(typeof COMPARED_FIELDS)[number], string> = {
  year: 'year', codeText: 'code_text', codeNumber: 'code_number', codeSuffix: 'code_suffix', area: 'area', client: 'client', project: 'project',
  deliveryDate: 'delivery_date', deliveryDateText: 'delivery_date_text', presentationYear: 'presentation_year', estimatedValue: 'estimated_value',
  valueText: 'value_text', notes: 'notes', status: 'status', currentFlag: 'current_flag',
};
const SQL_TYPE: Record<string, string> = {
  year: 'int', code_text: 'text', code_number: 'int', code_suffix: 'text', area: 'text', client: 'text', project: 'text', delivery_date: 'date',
  delivery_date_text: 'text', presentation_year: 'int', estimated_value: 'float8', value_text: 'text', notes: 'text', status: 'text', current_flag: 'int',
};
const COLS = Object.values(COLUMN);
const SELECT = `id, key, ${COLS.filter((c) => c !== 'delivery_date').join(', ')}, delivery_date::text AS delivery_date, row_number, source, present`;

type Row = Record<string, unknown> & { id: string; key: string; row_number: number; source: string; present: boolean };

const toRecord = (r: Row): StoredRecord => ({
  id: r.id, key: r.key, rowNumber: r.row_number, source: r.source, present: r.present,
  ...Object.fromEntries(COMPARED_FIELDS.map((f) => [f, (r[COLUMN[f]] ?? null)])),
} as StoredRecord);

@Injectable()
export class PgOfferControlRepository implements OfferControlRepository {
  constructor(private readonly db: Database) {}

  async existing() {
    const rows = (await this.db.query<Row>(`SELECT ${SELECT} FROM offer_control_record`)).rows;
    return new Map(rows.map((r) => [r.key, toRecord(r)]));
  }

  async save(meta: ImportMeta, records: OfferControlRecord[]) {
    return this.db.transaction(async (c) => {
      const importId = (await c.query<{ id: string }>(
        `INSERT INTO offer_control_import (file_name, file_path, file_size, file_modified_at, file_hash, name_date, records, added, updated, unchanged, missing,
                                           columns, repeated_headers)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, $11, $12) RETURNING id`,
        [meta.fileName, meta.filePath, meta.fileSize, meta.fileModifiedAt, meta.fileHash, meta.nameDate, meta.records, meta.added, meta.updated,
          meta.unchanged, JSON.stringify(meta.columns), JSON.stringify(meta.repeatedHeaders)],
      )).rows[0].id;
      const rows = records.map((r) => ({ key: r.key, row_number: r.rowNumber, source: r.source, ...Object.fromEntries(COMPARED_FIELDS.map((f) => [COLUMN[f], r[f]])) }));
      for (let i = 0; i < rows.length; i += 1000) {
        await c.query(
          `INSERT INTO offer_control_record (key, ${COLS.join(', ')}, row_number, source, import_id)
           SELECT key, ${COLS.join(', ')}, row_number, source, $2 FROM jsonb_to_recordset($1::jsonb) AS x(
             key text, ${COLS.map((col) => `${col} ${SQL_TYPE[col]}`).join(', ')}, row_number int, source text)
           ON CONFLICT (key) DO UPDATE SET ${COLS.map((col) => `${col} = EXCLUDED.${col}`).join(', ')}, row_number = EXCLUDED.row_number,
             source = EXCLUDED.source, import_id = EXCLUDED.import_id, present = true,
             updated_at = CASE WHEN (${COLS.map((col) => `offer_control_record.${col}`).join(', ')}) IS DISTINCT FROM (${COLS.map((col) => `EXCLUDED.${col}`).join(', ')})
                               THEN now() ELSE offer_control_record.updated_at END`,
          [JSON.stringify(rows.slice(i, i + 1000)), importId],
        );
      }
      const gone = await c.query(`UPDATE offer_control_record SET present = false, updated_at = now() WHERE import_id <> $1 AND present`, [importId]);
      const missing = gone.rowCount ?? 0;
      await c.query('UPDATE offer_control_import SET missing = $2 WHERE id = $1', [importId, missing]);
      return { importId, missing };
    });
  }

  async imports() {
    return (await this.db.query<Record<string, unknown>>(
      `SELECT id, file_name AS "fileName", file_path AS "filePath", file_size::float8 AS "fileSize", file_modified_at AS "fileModifiedAt",
              file_hash AS "fileHash", name_date::text AS "nameDate", imported_at AS "importedAt", records, added, updated, unchanged, missing,
              columns, repeated_headers AS "repeatedHeaders"
       FROM offer_control_import ORDER BY id DESC LIMIT 50`,
    )).rows;
  }

  async lastImport() {
    return (await this.db.query<{ id: string; fileName: string; importedAt: Date; records: number }>(
      `SELECT id, file_name AS "fileName", imported_at AS "importedAt", records FROM offer_control_import ORDER BY id DESC LIMIT 1`,
    )).rows[0] ?? null;
  }

  async presentRecords(): Promise<StoredRecord[]> {
    return (await this.db.query<Row>(`SELECT ${SELECT} FROM offer_control_record WHERE present ORDER BY id`)).rows.map(toRecord);
  }

  async record(id: string): Promise<StoredRecord | null> {
    const r = (await this.db.query<Row>(`SELECT ${SELECT} FROM offer_control_record WHERE id = $1`, [id])).rows[0];
    return r ? toRecord(r) : null;
  }
}
