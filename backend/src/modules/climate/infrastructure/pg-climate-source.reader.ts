import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import { spanishMonth, type PrecipClass } from '../domain/precip-comparison.js';
import type { ClimateRouteCandidate, ClimateSourceReader, MunicipalitySource, ScheduleSource, WorkbookRef } from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Extração concluída da planilha de custo vigente do escopo (indicada pelo orçamentista). */
export async function currentWorkbook(db: Database, opportunityId: string, scope: string): Promise<WorkbookRef | null> {
  const r = (await db.query<Row>(
    `SELECT e.id, e.file_id, e.file_name, coalesce(f.path, e.file_path) AS path, f.revision, e.finished_at
     FROM cost_study_selection s JOIN extraction e ON e.file_id = s.file_id LEFT JOIN file f ON f.id = e.file_id
     WHERE s.opportunity_id = $1 AND s.scope = $2 AND s.role = 'current' AND e.source = 'workbook' AND e.status = 'completed'
     ORDER BY e.finished_at DESC LIMIT 1`, [opportunityId, scope],
  )).rows[0];
  return r ? {
    extractionId: String(r.id), fileId: str(r.file_id), fileName: String(r.file_name), path: str(r.path), revision: str(r.revision),
    extractedAt: r.finished_at instanceof Date ? r.finished_at.toISOString() : str(r.finished_at),
  } : null;
}

/** Lista de municípios de um texto livre ("Fundão/ES, Viana/ES e Serra/ES"). */
export function splitMunicipalities(text: string): string[] {
  return text.split(/\s*(?:;|,|\n|\se\s)\s*/).map((s) => s.replace(/^[-•\s]+|[.\s]+$/g, '').trim()).filter((s) => s.length > 1);
}

@Injectable()
export class PgClimateSourceReader implements ClimateSourceReader {
  constructor(private readonly db: Database) {}

  async opportunity(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT id, folder, category FROM opportunity WHERE id = $1 AND removed_at IS NULL', [id])).rows[0];
    return r ? { id: String(r.id), folder: String(r.folder), category: String(r.category) } : null;
  }

  private async routes(opportunityId: string, scope: string) {
    return (await this.db.query<Row>(
      `SELECT d.id, d.file_id, d.member_path, d.name, f.path, f.section, d.revision, to_char(d.delivery_date, 'YYYY-MM-DD') AS delivery_date, d.route
       FROM document d JOIN file f ON f.id = d.file_id
       WHERE d.opportunity_id = $1 AND coalesce(d.lot, '') = $2 AND d.route IS NOT NULL AND d.is_current AND d.duplicate_of IS NULL AND f.state <> 'removed'
       ORDER BY f.path, d.member_path`, [opportunityId, scope],
    )).rows;
  }

  async routeCandidates(opportunityId: string, scope: string): Promise<ClimateRouteCandidate[]> {
    return (await this.routes(opportunityId, scope)).flatMap((r) => {
      const route = r.route as { axis: { name: string; lengthKm: number; rule: 'name' | 'longest' } | null; municipalities?: string[] };
      if (!route.axis) return [];
      return [{
        documentId: String(r.id), fileId: String(r.file_id), memberPath: String(r.member_path ?? ''), name: String(r.name),
        path: `${String(r.path)}${r.member_path ? ` › ${String(r.member_path)}` : ''}`, section: str(r.section), revision: str(r.revision), deliveryDate: str(r.delivery_date),
        axisName: route.axis.name, axisRule: route.axis.rule, axisLengthKm: route.axis.lengthKm, municipalities: route.municipalities ?? [],
      }];
    });
  }

  async municipalities(opportunityId: string, scope: string): Promise<MunicipalitySource> {
    for (const r of await this.routes(opportunityId, scope)) {
      const names = (r.route as { municipalities?: string[] }).municipalities ?? [];
      if (names.length) return { names, origin: { kind: 'route', documentId: String(r.id), fileId: String(r.file_id), path: String(r.path) } };
    }
    // Sem município nos traçados: o campo "municípios" preenchido pelos documentos na página do projeto.
    const f = (await this.db.query<Row>(
      `SELECT pf.value, pf.document_id, pf.locator, pf.quote, d.file_id, fl.path
       FROM project_field_run run JOIN project_field pf ON pf.run_id = run.id
       LEFT JOIN document d ON d.id = pf.document_id LEFT JOIN file fl ON fl.id = d.file_id
       WHERE run.opportunity_id = $1 AND run.scope = $2 AND run.status = 'completed' AND pf.key = 'municipalities' AND pf.found
       ORDER BY run.created_at DESC LIMIT 1`, [opportunityId, scope],
    )).rows[0];
    if (f?.value) {
      return {
        names: splitMunicipalities(String(f.value)),
        origin: { kind: 'project_field', documentId: str(f.document_id), fileId: str(f.file_id), path: str(f.path), locator: str(f.locator), quote: str(f.quote) },
      };
    }
    return { names: [], origin: null };
  }

  async schedule(opportunityId: string, scope: string): Promise<ScheduleSource> {
    const workbook = await currentWorkbook(this.db, opportunityId, scope);
    if (!workbook) return { workbook: null, startDate: null, activities: [], precip: [] };
    const id = workbook.extractionId;
    const start = (await this.db.query<Row>(
      `SELECT text_value, source FROM extraction_indicator WHERE extraction_id = $1 AND sheet = 'Info&Cond' AND key = 'schedule_start_date' AND text_value ~ '^\\d{4}-\\d{2}-\\d{2}'`, [id],
    )).rows[0];
    const activities = (await this.db.query<Row>(
      'SELECT line, sheet, section, start_month, end_month, source FROM extraction_schedule WHERE extraction_id = $1 ORDER BY line, sort_order', [id],
    )).rows.map((r) => ({
      line: Number(r.line), sheet: String(r.sheet), section: String(r.section),
      startMonth: r.start_month === null ? null : Number(r.start_month), endMonth: r.end_month === null ? null : Number(r.end_month),
      source: r.source as { startMonth?: string; endMonth?: string },
    }));
    const precip: PrecipClass[] = (await this.db.query<Row>(
      `SELECT line, key, text_value, source FROM extraction_technical_datum WHERE extraction_id = $1 AND sheet = 'Precip' AND group_name = 'rainfall' AND text_value IS NOT NULL`, [id],
    )).rows.flatMap((r) => {
      const month = spanishMonth(String(r.key));
      return month && r.line !== null ? [{ line: Number(r.line), month, text: String(r.text_value), source: String(r.source) }] : [];
    });
    return { workbook, startDate: start ? { value: String(start.text_value).slice(0, 10), source: String(start.source) } : null, activities, precip };
  }
}
