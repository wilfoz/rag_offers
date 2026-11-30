import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Database, insertRows } from '../../../shared/database/database.js';
import { requirementKey, type Compliance } from '../domain/requirement.js';
import type {
  AnalysisRecord, ChangeEffectRepository, NewRequirement, NewRisk, OutputWriter, RequirementRecord, RfpAnalysisRepository, RiskRecord,
} from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

const toAnalysis = (r: Row): AnalysisRecord => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), documentIds: (r.document_ids as (string | number)[]).map(String),
  costExtractionId: str(r.cost_extraction_id), taskId: str(r.task_id), status: r.status as AnalysisRecord['status'], requirements: Number(r.requirements),
  risks: Number(r.risks), discarded: Number(r.discarded), progress: r.progress as Record<string, unknown>, createdAt: r.created_at as Date,
  startedAt: (r.started_at as Date | null) ?? null, finishedAt: (r.finished_at as Date | null) ?? null, error: str(r.error),
});

const SOURCE_COLUMNS = `x.document_id, x.file_id, x.member_path, x.document_name, x.chunk_id, x.locator, x.quote, f.path AS file_path, d.revision,
  to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date`;
const SOURCE_JOINS = 'LEFT JOIN file f ON f.id = x.file_id LEFT JOIN document d ON d.id = x.document_id';

const source = (r: Row) => ({
  documentId: str(r.document_id), fileId: str(r.file_id), memberPath: String(r.member_path), documentName: String(r.document_name), chunkId: str(r.chunk_id),
  locator: String(r.locator), quote: String(r.quote), filePath: str(r.file_path), revision: str(r.revision), deliveryDate: str(r.delivery_date),
});

const toRequirement = (r: Row): RequirementRecord => ({
  ...source(r), id: String(r.id), position: Number(r.position), category: r.category as RequirementRecord['category'], text: String(r.text),
  compliance: r.compliance as Compliance, complianceOrigin: r.compliance_origin as RequirementRecord['complianceOrigin'],
  suggestedCompliance: (r.suggested_compliance as Compliance | null) ?? null, justification: str(r.justification),
  workbookFacts: r.workbook_facts as RequirementRecord['workbookFacts'], confirmedAt: (r.confirmed_at as Date | null) ?? null, note: str(r.note),
});

const toRisk = (r: Row): RiskRecord => ({
  ...source(r), id: String(r.id), position: Number(r.position), text: String(r.text), responsible: r.responsible as RiskRecord['responsible'], limit: str(r.limit_text),
});

@Injectable()
export class PgRfpAnalysisRepository implements RfpAnalysisRepository {
  constructor(private readonly db: Database) {}

  async create(a: { opportunityId: string; scope: string; documentIds: string[] }) {
    const r = await this.db.query<{ id: string }>(
      `INSERT INTO rfp_analysis (opportunity_id, scope, document_ids, status) VALUES ($1, $2, $3::bigint[], 'pending') RETURNING id`,
      [a.opportunityId, a.scope, a.documentIds],
    );
    return String(r.rows[0].id);
  }

  async attachTask(id: string, taskId: string) {
    await this.db.query('UPDATE rfp_analysis SET task_id = $2 WHERE id = $1', [id, taskId]);
  }

  async start(id: string, costExtractionId: string | null) {
    await this.db.query(`UPDATE rfp_analysis SET status = 'running', started_at = now(), cost_extraction_id = $2, error = NULL WHERE id = $1`, [id, costExtractionId]);
  }

  async progress(id: string, progress: Record<string, unknown>) {
    await this.db.query('UPDATE rfp_analysis SET progress = progress || $2::jsonb WHERE id = $1', [id, JSON.stringify(progress)]);
  }

  async complete(id: string, items: { requirements: NewRequirement[]; risks: NewRisk[]; discarded: number }) {
    await this.db.transaction(async (c) => {
      await c.query('DELETE FROM rfp_requirement WHERE analysis_id = $1', [id]);
      await c.query('DELETE FROM rfp_risk WHERE analysis_id = $1', [id]);
      await insertRows(c, 'rfp_requirement', {
        analysis_id: 'bigint', position: 'integer', category: 'text', text: 'text', document_id: 'bigint', file_id: 'bigint', member_path: 'text',
        document_name: 'text', chunk_id: 'bigint', locator: 'text', quote: 'text', compliance: 'text', compliance_origin: 'text',
        suggested_compliance: 'text', justification: 'text', workbook_facts: 'jsonb', confirmed_at: 'timestamptz', note: 'text',
      }, items.requirements.map((r, i) => ({
        analysis_id: id, position: i + 1, category: r.category, text: r.text, document_id: r.documentId, file_id: r.fileId, member_path: r.memberPath,
        document_name: r.documentName, chunk_id: r.chunkId, locator: r.locator, quote: r.quote, compliance: r.compliance, compliance_origin: r.complianceOrigin,
        suggested_compliance: r.suggestedCompliance, justification: r.justification, workbook_facts: r.workbookFacts, confirmed_at: r.confirmedAt, note: r.note,
      })), 500);
      await insertRows(c, 'rfp_risk', {
        analysis_id: 'bigint', position: 'integer', text: 'text', responsible: 'text', limit_text: 'text', document_id: 'bigint', file_id: 'bigint',
        member_path: 'text', document_name: 'text', chunk_id: 'bigint', locator: 'text', quote: 'text',
      }, items.risks.map((r, i) => ({
        analysis_id: id, position: i + 1, text: r.text, responsible: r.responsible, limit_text: r.limit, document_id: r.documentId, file_id: r.fileId,
        member_path: r.memberPath, document_name: r.documentName, chunk_id: r.chunkId, locator: r.locator, quote: r.quote,
      })), 500);
      await c.query(
        `UPDATE rfp_analysis SET status = 'completed', finished_at = now(), requirements = $2, risks = $3, discarded = $4, progress = progress || '{"step":"done"}'::jsonb WHERE id = $1`,
        [id, items.requirements.length, items.risks.length, items.discarded],
      );
    });
  }

  async fail(id: string, error: string) {
    await this.db.query(`UPDATE rfp_analysis SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [id, error]);
  }

  async get(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT * FROM rfp_analysis WHERE id = $1', [id])).rows[0];
    return r ? toAnalysis(r) : null;
  }

  async latest(opportunityId: string, scope: string) {
    const r = (await this.db.query<Row>('SELECT * FROM rfp_analysis WHERE opportunity_id = $1 AND scope = $2 ORDER BY id DESC LIMIT 1', [opportunityId, scope])).rows[0];
    return r ? toAnalysis(r) : null;
  }

  async items(id: string) {
    const requirements = (await this.db.query<Row>(
      `SELECT x.*, ${SOURCE_COLUMNS} FROM rfp_requirement x ${SOURCE_JOINS} WHERE x.analysis_id = $1 ORDER BY x.position`, [id],
    )).rows.map(toRequirement);
    const risks = (await this.db.query<Row>(
      `SELECT x.*, ${SOURCE_COLUMNS} FROM rfp_risk x ${SOURCE_JOINS} WHERE x.analysis_id = $1 ORDER BY x.position`, [id],
    )).rows.map(toRisk);
    return { requirements, risks };
  }

  async confirmations(opportunityId: string, scope: string) {
    const rows = (await this.db.query<Row>(
      `SELECT x.file_id, x.member_path, x.text, x.compliance, x.confirmed_at, x.note FROM rfp_requirement x JOIN rfp_analysis a ON a.id = x.analysis_id
       WHERE a.opportunity_id = $1 AND a.scope = $2 AND x.compliance_origin = 'confirmed' ORDER BY x.confirmed_at`, [opportunityId, scope],
    )).rows;
    return rows.map((r) => ({
      key: requirementKey(`${r.file_id}|${r.member_path}`, String(r.text)), compliance: r.compliance as Compliance, confirmedAt: r.confirmed_at as Date, note: str(r.note),
    }));
  }

  async confirm(requirementId: string, compliance: Compliance, note: string | null) {
    if (!/^\d+$/.test(requirementId)) return null;
    const u = await this.db.query(
      `UPDATE rfp_requirement SET compliance = $2, compliance_origin = 'confirmed', confirmed_at = now(), note = $3 WHERE id = $1`, [requirementId, compliance, note],
    );
    if (!u.rowCount) return null;
    const r = (await this.db.query<Row>(`SELECT x.*, ${SOURCE_COLUMNS} FROM rfp_requirement x ${SOURCE_JOINS} WHERE x.id = $1`, [requirementId])).rows[0];
    return toRequirement(r);
  }
}

@Injectable()
export class PgChangeEffectRepository implements ChangeEffectRepository {
  constructor(private readonly db: Database) {}

  async effects(beforeId: string, afterId: string) {
    const rows = (await this.db.query<Row>('SELECT passage_key, effect FROM rfp_change_effect WHERE before_document_id = $1 AND after_document_id = $2', [beforeId, afterId])).rows;
    return new Map(rows.map((r) => [String(r.passage_key), String(r.effect)]));
  }

  async save(beforeId: string, afterId: string, effects: { key: string; effect: string }[]) {
    if (!effects.length) return;
    await this.db.query(
      `INSERT INTO rfp_change_effect (before_document_id, after_document_id, passage_key, effect)
       SELECT $1, $2, x.key, x.effect FROM jsonb_to_recordset($3::jsonb) AS x(key text, effect text)
       ON CONFLICT (before_document_id, after_document_id, passage_key) DO UPDATE SET effect = EXCLUDED.effect, created_at = now()`,
      [beforeId, afterId, JSON.stringify(effects)],
    );
  }
}

/** Pasta de destino dos arquivos gerados: grava sempre um arquivo novo, com sufixo -2, -3 se o nome existir. */
export class FsOutputWriter implements OutputWriter {
  constructor(private readonly dir: string) {}

  async writeNew(baseName: string, extension: string, bytes: Uint8Array) {
    await fs.mkdir(this.dir, { recursive: true });
    for (let i = 1; i < 1000; i++) {
      const file = path.join(this.dir, `${baseName}${i > 1 ? `-${i}` : ''}${extension}`);
      try {
        await fs.writeFile(file, bytes, { flag: 'wx' });
        return file;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      }
    }
    throw new Error('Não foi possível escolher um nome novo na pasta de destino');
  }
}
