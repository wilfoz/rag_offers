import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database/database.js';
import type { WorkbookRef } from '../../../shared/domain/value-source.js';
import type { PriceSet } from '../domain/field-map.js';
import { TEMPLATE_FILES, type TemplateKind } from '../domain/template-marks.js';
import type {
  AssemblySourceReader, HistogramSheet, ProposalDraft, ProposalDraftRepository, ProposalFileStore, TemplateStore,
} from '../application/ports.js';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v));

@Injectable()
export class PgAssemblySourceReader implements AssemblySourceReader {
  constructor(private readonly db: Database) {}

  async deliveredProposal(opportunityId: string, scope: string) {
    const rows = (await this.db.query<Row>(
      `SELECT id, path FROM file WHERE opportunity_id = $1 AND state <> 'removed' AND section ILIKE 'Proposta Entregue%' ORDER BY path`, [opportunityId],
    )).rows.map((r) => ({ id: String(r.id), path: String(r.path) }));
    // Nos estudos de leilão, só as do lote (pasta com o nome do lote no caminho).
    return scope ? rows.filter((r) => r.path.split('/').includes(scope)) : rows;
  }

  async prices(opportunityId: string, scope: string) {
    const sel = (await this.db.query<Row>(
      `SELECT s.file_id, s.role, s.reidi, f.revision, f.path,
              (SELECT e.id FROM extraction e WHERE e.file_id = s.file_id AND e.source = 'workbook' AND e.status = 'completed' ORDER BY e.finished_at DESC LIMIT 1) AS extraction_id
       FROM cost_study_selection s JOIN file f ON f.id = s.file_id WHERE s.opportunity_id = $1 AND s.scope = $2`, [opportunityId, scope],
    )).rows;
    const sets: PriceSet[] = [];
    const notes: string[] = [];
    for (const s of sel) {
      if (!s.extraction_id) { if (s.reidi) notes.push(`${s.reidi === 'with_reidi' ? 'com' : 'sem'} REIDI: planilha indicada ainda não extraída`); continue; }
      const id = String(s.extraction_id);
      const reidiCell = (await this.db.query<Row>(`SELECT text_value, source FROM extraction_indicator WHERE extraction_id = $1 AND sheet = 'RT' AND key = 'reidi'`, [id])).rows[0];
      const fromRt = /^s[ií]/i.test(String(reidiCell?.text_value ?? '')) ? 'with_reidi' : /^no/i.test(String(reidiCell?.text_value ?? '')) ? 'without_reidi' : null;
      const reidi = (s.reidi as PriceSet['reidi'] | null) ?? fromRt;
      if (!reidi) continue;
      const how = s.reidi ? 'indicada pelo orçamentista' : `REIDI "${String(reidiCell!.text_value)}" em ${String(reidiCell!.source)}`;
      const groups = (await this.db.query<Row>(
        `SELECT line, sale, source->>'sale' AS source FROM extraction_cost_group WHERE extraction_id = $1 AND name = 'TOTAL EPC'`, [id],
      )).rows;
      const e = (await this.db.query<Row>(`SELECT e.file_id, e.file_name, coalesce(f.path, e.file_path) AS path, f.revision, e.finished_at FROM extraction e LEFT JOIN file f ON f.id = e.file_id WHERE e.id = $1`, [id])).rows[0];
      const ref: WorkbookRef = { extractionId: id, fileId: str(e.file_id), fileName: String(e.file_name), path: str(e.path), revision: str(e.revision), extractedAt: iso(e.finished_at) };
      const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
      const total = groups.find((g) => g.line === null);
      sets.push({ ref, reidi, how, lines: groups.filter((g) => g.line !== null).map((g) => ({ number: Number(g.line), sale: num(g.sale), source: str(g.source) })), total: { sale: num(total?.sale), source: str(total?.source) } });
    }
    const pick = (r: PriceSet['reidi']) => sets.find((x) => x.reidi === r) ?? null;
    const w = pick('with_reidi'), wo = pick('without_reidi');
    const reason = (r: PriceSet['reidi']) => notes.find((n) => n.startsWith(r === 'with_reidi' ? 'com' : 'sem'))
      ?? `nenhuma planilha ${r === 'with_reidi' ? 'com' : 'sem'} REIDI indicada e extraída para este escopo`;
    return { with: w, without: wo, reason: { with: w ? null : reason('with_reidi'), without: wo ? null : reason('without_reidi') } };
  }

  async histogram(workbook: WorkbookRef): Promise<HistogramSheet[]> {
    const rows = (await this.db.query<Row>(
      `SELECT line, sheet, block, name, months FROM extraction_histogram WHERE extraction_id = $1 ORDER BY line NULLS LAST, sort_order`, [workbook.extractionId],
    )).rows;
    const bySheet = new Map<string, HistogramSheet>();
    for (const r of rows) {
      const months = (r.months as { number: number; date: string | null; value: number | null }[]) ?? [];
      const sheet = String(r.sheet);
      const s = bySheet.get(sheet) ?? { sheet, months: months.map((m) => ({ number: Number(m.number), date: m.date ?? null })), rows: [] };
      s.rows.push({ block: String(r.block), name: String(r.name), values: months.map((m) => (typeof m.value === 'number' ? m.value : 0)) });
      bySheet.set(sheet, s);
    }
    // Meses do primeiro ao último com algum valor, em cada aba.
    return [...bySheet.values()].map((s) => {
      const used = s.months.map((_, i) => i).filter((i) => s.rows.some((r) => r.values[i]));
      if (!used.length) return { ...s, rows: [] };
      const [a, b] = [used[0], used[used.length - 1] + 1];
      return { sheet: s.sheet, months: s.months.slice(a, b), rows: s.rows.filter((r) => r.values.slice(a, b).some((v) => v)).map((r) => ({ ...r, values: r.values.slice(a, b) })) };
    });
  }

  async files(opportunityId: string, ids: string[]) {
    if (!ids.length) return [];
    return (await this.db.query<Row>(
      `SELECT id, path FROM file WHERE opportunity_id = $1 AND id = ANY($2::bigint[]) AND state <> 'removed' ORDER BY path`, [opportunityId, ids.filter((x) => /^\d+$/.test(x))],
    )).rows.map((r) => ({ fileId: String(r.id), path: String(r.path) }));
  }
}

const draft = (r: Row): ProposalDraft => ({
  id: String(r.id), opportunityId: String(r.opportunity_id), scope: String(r.scope), revision: Number(r.revision), status: r.status as ProposalDraft['status'],
  folder: String(r.folder), files: r.files as ProposalDraft['files'], fields: r.fields as ProposalDraft['fields'], leftovers: (r.leftovers as string[]) ?? [],
  complementary: (r.complementary as ProposalDraft['complementary']) ?? [], changes: (r.changes as ProposalDraft['changes']) ?? null,
  extractionId: str(r.extraction_id), createdAt: iso(r.created_at)!, approvedAt: iso(r.approved_at),
});

@Injectable()
export class PgProposalDraftRepository implements ProposalDraftRepository {
  constructor(private readonly db: Database) {}

  async list(opportunityId: string, scope: string) {
    return (await this.db.query<Row>('SELECT * FROM proposal_draft WHERE opportunity_id = $1 AND scope = $2 ORDER BY revision DESC', [opportunityId, scope])).rows.map(draft);
  }

  async get(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>('SELECT * FROM proposal_draft WHERE id = $1', [id])).rows[0];
    return r ? draft(r) : null;
  }

  async save(d: Omit<ProposalDraft, 'id' | 'createdAt' | 'approvedAt' | 'status'>) {
    const r = (await this.db.query<Row>(
      `INSERT INTO proposal_draft (opportunity_id, scope, revision, status, folder, files, fields, leftovers, complementary, changes, extraction_id)
       VALUES ($1, $2, $3, 'draft', $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [d.opportunityId, d.scope, d.revision, d.folder, JSON.stringify(d.files), JSON.stringify(d.fields), JSON.stringify(d.leftovers), JSON.stringify(d.complementary),
        d.changes ? JSON.stringify(d.changes) : null, d.extractionId],
    )).rows[0];
    return draft(r);
  }

  async approve(id: string) {
    if (!/^\d+$/.test(id)) return null;
    const r = (await this.db.query<Row>(`UPDATE proposal_draft SET status = 'approved', approved_at = coalesce(approved_at, now()) WHERE id = $1 RETURNING *`, [id])).rows[0];
    return r ? draft(r) : null;
  }
}

/** Templates marcados em templates/marcadores (pasta montada somente leitura). */
export class FsTemplateStore implements TemplateStore {
  constructor(private readonly dir: string) {}

  async read(kind: TemplateKind) {
    const rel = TEMPLATE_FILES[kind].marked;
    try {
      const buf = await fs.readFile(path.join(this.dir, ...rel.split('/')), { flag: 'r' });
      return { bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.length), name: `templates/${rel}` };
    } catch { return null; }
  }
}

/** Pasta de saída: subpastas relativas, criação exclusiva, todos os arquivos ou nenhum. */
export class FsProposalFileStore implements ProposalFileStore {
  constructor(private readonly root: string) {}

  private dir(folder: string) {
    const root = path.resolve(this.root);
    const dir = path.resolve(root, ...folder.split('/'));
    if (dir !== root && !dir.startsWith(root + path.sep)) throw new Error('Pasta de destino fora da pasta de saída');
    return dir;
  }

  async existing(folder: string, names: string[]) {
    const dir = this.dir(folder);
    const out: string[] = [];
    for (const n of names) if (await fs.stat(path.join(dir, n)).then(() => true, () => false)) out.push(n);
    return out;
  }

  async writeAll(folder: string, files: { name: string; bytes: Uint8Array }[]) {
    const dir = this.dir(folder);
    await fs.mkdir(dir, { recursive: true });
    const written: string[] = [];
    try {
      for (const f of files) {
        const file = path.join(dir, f.name);
        await fs.writeFile(file, f.bytes, { flag: 'wx' });
        written.push(file);
      }
    } catch (e) {
      // Só os arquivos criados agora, por esta gravação, são desfeitos.
      await Promise.all(written.map((w) => fs.rm(w, { force: true })));
      throw e;
    }
  }

  async read(folder: string, name: string) {
    const buf = await fs.readFile(path.join(this.dir(folder), path.basename(name)), { flag: 'r' });
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  }
}
