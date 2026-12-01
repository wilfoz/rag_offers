import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import { splitRef, type FieldSource, type WorkbookRef } from '../../../shared/domain/value-source.js';
import { FORM_TEMPLATES, type FormData, type FormId } from '../domain/form-map.js';
import type { RiskCandidate, ValidProposal } from '../domain/form-risks.js';
import type { FormFiller, FormRepository, FormRisk, FormRiskRepository, FormRiskRun, FormSourceReader, FormTemplateStore, GeneratedForm } from '../application/ports.js';
import { fillForm } from './fill-form.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v));

@Injectable()
export class PgFormSourceReader implements FormSourceReader {
  constructor(private readonly db: Database) {}

  async economics(workbook: WorkbookRef): Promise<FormData['economics']> {
    const id = workbook.extractionId;
    const total = (await this.db.query<Row>(
      `SELECT sale, source->>'sale' AS ref FROM extraction_cost_group WHERE extraction_id = $1 AND line IS NULL AND name = 'TOTAL EPC' LIMIT 1`, [id],
    )).rows[0];
    const margin = (await this.db.query<Row>(
      `SELECT number_value, source FROM extraction_indicator WHERE extraction_id = $1 AND sheet = 'BDI' AND key = 'gross_margin_pct' AND number_value IS NOT NULL LIMIT 1`, [id],
    )).rows[0];
    return {
      workbook,
      saleTotal: total?.sale != null && total.ref ? { value: Number(total.sale), ref: String(total.ref) } : null,
      grossMarginPct: margin ? { value: Number(margin.number_value), ref: String(margin.source) } : null,
    };
  }

  async riskCandidates(opportunityId: string, scope: string, workbook: WorkbookRef | null) {
    const analysis = (await this.db.query<Row>(
      `SELECT id FROM rfp_analysis WHERE opportunity_id = $1 AND scope = $2 AND status = 'completed' ORDER BY id DESC LIMIT 1`, [opportunityId, scope],
    )).rows[0];
    const candidates: RiskCandidate[] = [];
    if (analysis) {
      const rows = (await this.db.query<Row>(
        `SELECT r.id, r.text, r.responsible, r.limit_text, r.document_name, r.member_path, r.locator, r.quote, r.file_id, f.path
         FROM rfp_risk r LEFT JOIN file f ON f.id = r.file_id WHERE r.analysis_id = $1 ORDER BY r.position`, [analysis.id],
      )).rows;
      for (const r of rows) {
        const where = [String(r.document_name ?? ''), str(r.locator)].filter(Boolean).join(', ');
        const source: FieldSource = {
          kind: 'document', title: 'Risco da análise do RFP', value: String(r.text), file: { ...(r.file_id ? { id: String(r.file_id) } : {}), path: str(r.path) ?? String(r.document_name ?? '') },
          location: [str(r.member_path) ? `Dentro do ZIP: ${String(r.member_path)}` : null, str(r.locator)].filter(Boolean).join(' · ') || 'documento do cliente', excerpt: str(r.quote),
        };
        const detail = [r.responsible ? `responsable: ${String(r.responsible)}` : null, r.limit_text ? `límite: ${String(r.limit_text)}` : null].filter(Boolean).join('; ');
        candidates.push({ id: `R${String(r.id)}`, origin: 'rfp', text: String(r.text), detail: detail || null, source, ref: where });
      }
    }
    if (workbook) {
      const rows = (await this.db.query<Row>(
        `SELECT id, sheet, category, name, situation, perceived_risks, consideration, rating, cost_impact_pct, source FROM extraction_risk WHERE extraction_id = $1 ORDER BY line, sort_order`,
        [workbook.extractionId],
      )).rows;
      for (const r of rows) {
        const src = (r.source as Record<string, string>) ?? {};
        const ref = src.name ?? `${String(r.sheet)}`;
        const { sheet, cell } = splitRef(ref);
        const text = [r.category, r.name].filter(Boolean).map(String).join(' › ');
        const detail = [r.situation, r.perceived_risks, r.consideration].filter((x) => x && String(x).trim() && String(x) !== '0').map(String).join(' | ')
          + (r.rating ? ` | valoración: ${String(r.rating)}` : '') + (r.cost_impact_pct ? ` | impacto: ${(Number(r.cost_impact_pct) * 100).toFixed(1)} %` : '');
        const source: FieldSource = {
          kind: 'workbook', title: 'Risco da planilha de custo', value: text, file: { ...(workbook.fileId ? { id: workbook.fileId } : {}), path: workbook.path ?? workbook.fileName },
          sheet, cell, revision: workbook.revision ? `${workbook.revision} · vigente` : 'vigente', extractedAt: workbook.extractedAt,
        };
        candidates.push({ id: `K${String(r.id)}`, origin: 'workbook', text, detail: detail.replace(/^ \| /, '') || null, source, ref });
      }
    }
    return { candidates, rfpAnalysisId: analysis ? String(analysis.id) : null };
  }
}

const runOf = (r: Row): FormRiskRun => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), status: r.status as FormRiskRun['status'], taskId: str(r.task_id),
  rfpAnalysisId: str(r.rfp_analysis_id), extractionId: str(r.extraction_id), candidates: r.candidates == null ? null : Number(r.candidates),
  dropped: r.dropped == null ? null : Number(r.dropped), error: str(r.error), createdAt: iso(r.created_at)!, finishedAt: iso(r.finished_at),
});
const riskOf = (r: Row): FormRisk => ({
  id: String(r.id), position: Number(r.position), topic: String(r.topic), summary: String(r.summary), sources: r.sources as FormRisk['sources'], discarded: Boolean(r.discarded),
});

@Injectable()
export class PgFormRiskRepository implements FormRiskRepository {
  constructor(private readonly db: Database) {}

  async createRun(opportunityId: string, scope: string) {
    return String((await this.db.query<Row>(`INSERT INTO form_risk_run (opportunity_id, scope, status) VALUES ($1, $2, 'queued') RETURNING id`, [opportunityId, scope])).rows[0].id);
  }

  async setTask(runId: string, taskId: string) { await this.db.query('UPDATE form_risk_run SET task_id = $2 WHERE id = $1', [runId, taskId]); }

  async run(runId: string) {
    if (!/^\d+$/.test(runId)) return null;
    const r = (await this.db.query<Row>('SELECT * FROM form_risk_run WHERE id = $1', [runId])).rows[0];
    return r ? runOf(r) : null;
  }

  async latestRun(opportunityId: string, scope: string) {
    const r = (await this.db.query<Row>('SELECT * FROM form_risk_run WHERE opportunity_id = $1 AND scope = $2 ORDER BY id DESC LIMIT 1', [opportunityId, scope])).rows[0];
    return r ? runOf(r) : null;
  }

  async start(runId: string) { await this.db.query(`UPDATE form_risk_run SET status = 'running', error = NULL WHERE id = $1`, [runId]); }

  async finish(runId: string, v: { rfpAnalysisId: string | null; extractionId: string | null; candidates: number; dropped: number; proposals: ValidProposal[] }) {
    await this.db.transaction(async (c) => {
      await c.query('DELETE FROM form_risk WHERE run_id = $1', [runId]);
      for (const [i, p] of v.proposals.entries()) {
        const sources = p.candidates.map(({ id, origin, text, ref, source }) => ({ id, origin, text, ref, source }));
        await c.query('INSERT INTO form_risk (run_id, position, topic, summary, sources) VALUES ($1, $2, $3, $4, $5)', [runId, i, p.topic, p.summary, JSON.stringify(sources)]);
      }
      await c.query(
        `UPDATE form_risk_run SET status = 'completed', rfp_analysis_id = $2, extraction_id = $3, candidates = $4, dropped = $5, finished_at = now() WHERE id = $1`,
        [runId, v.rfpAnalysisId, v.extractionId, v.candidates, v.dropped],
      );
    });
  }

  async fail(runId: string, error: string) {
    await this.db.query(`UPDATE form_risk_run SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [runId, error.slice(0, 2000)]);
  }

  async risks(runId: string) {
    return (await this.db.query<Row>('SELECT * FROM form_risk WHERE run_id = $1 ORDER BY position', [runId])).rows.map(riskOf);
  }

  async setDiscarded(riskId: string, discarded: boolean) {
    if (!/^\d+$/.test(riskId)) return null;
    const r = (await this.db.query<Row>('UPDATE form_risk SET discarded = $2 WHERE id = $1 RETURNING *', [riskId, discarded])).rows[0];
    return r ? riskOf(r) : null;
  }
}

const formOf = (r: Row): GeneratedForm => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), form: r.form as FormId, folder: String(r.folder), fileName: String(r.file_name),
  fields: r.fields as GeneratedForm['fields'], manual: r.manual as string[], riskRunId: str(r.risk_run_id), risks: Number(r.risks), createdAt: iso(r.created_at)!,
});

@Injectable()
export class PgFormRepository implements FormRepository {
  constructor(private readonly db: Database) {}

  async save(f: Omit<GeneratedForm, 'id' | 'createdAt'>) {
    const r = (await this.db.query<Row>(
      `INSERT INTO opportunity_form (opportunity_id, scope, form, folder, file_name, fields, manual, risk_run_id, risks) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [f.opportunityId, f.scope, f.form, f.folder, f.fileName, JSON.stringify(f.fields), JSON.stringify(f.manual), f.riskRunId, f.risks],
    )).rows[0];
    return formOf(r);
  }

  async list(opportunityId: string, scope: string) {
    return (await this.db.query<Row>('SELECT * FROM opportunity_form WHERE opportunity_id = $1 AND scope = $2 ORDER BY created_at DESC', [opportunityId, scope])).rows.map(formOf);
  }

  async get(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT * FROM opportunity_form WHERE id = $1', [id])).rows[0];
    return r ? formOf(r) : null;
  }
}

/** Fichas em branco em templates/fichas (pasta montada somente leitura). */
export class FsFormTemplateStore implements FormTemplateStore {
  constructor(private readonly dir: string) {}

  async read(form: FormId) {
    try {
      const buf = await fs.readFile(path.join(this.dir, 'fichas', FORM_TEMPLATES[form]), { flag: 'r' });
      return { bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.length), name: `templates/fichas/${FORM_TEMPLATES[form]}` };
    } catch { return null; }
  }
}

export class DocxFormFiller implements FormFiller {
  fill(bytes: Uint8Array, form: FormId, values: Parameters<FormFiller['fill']>[2], risks: Parameters<FormFiller['fill']>[3]) {
    return fillForm(bytes, form, values, risks);
  }
}
