import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { UNIT_OF_WORK, type UnitOfWork } from '../../../shared/application/unit-of-work.port.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { ANALYZE_FILE_TASK, analysisTaskKey } from './task-types.js';
import { costWorkbookScope } from '../../inventory/domain/cost-scope.js';
import type { OpportunityCategory } from '../../inventory/domain/opportunity-folder.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { analysisScope, type AnalysisLimits, type ExtractorKind } from '../domain/analysis-scope.js';
import { chunkUnits } from '../domain/chunking.js';
import { classifyByRule, DOCUMENT_KINDS, DOCUMENT_SUBTYPES, type DocumentKind, type DocumentSubtype } from '../domain/document-kind.js';
import { resolveDuplicates } from '../domain/duplicates.js';
import { effectivePath } from '../domain/effective-path.js';
import { detectLanguage } from '../domain/language.js';
import { currentMembers, familyKey, revisionFromName } from '../domain/revision-family.js';
import { IndexChunks } from './index-chunks.use-case.js';
import {
  ANALYSIS_FILE_SOURCE, ANALYSIS_LIMITS, ARCHIVE_READER, CONTENT_READER, DOCUMENT_REPOSITORY, TEXT_EXTRACTOR,
  type AnalysisFile, type AnalysisFileSource, type ArchiveReader, type ContentReader, type DocumentRepository, type NewDocument, type TextExtractor,
} from './ports.js';

const CLASSIFICATION = z.object({
  kind: z.enum(DOCUMENT_KINDS as [DocumentKind, ...DocumentKind[]]),
  subtype: z.enum(DOCUMENT_SUBTYPES as [DocumentSubtype, ...DocumentSubtype[]]).nullable(),
  reason: z.string(),
});

const CLASSIFY_SYSTEM = `Você classifica documentos de propostas de construção de linhas de transmissão.
Tipos: client (documentos do cliente: edital, RFP, termo de referência, especificações), engineering (projetos, topografia, sondagem),
supplier (cotações e propostas de fornecedores), aneel (documentos da ANEEL), proposal (proposta técnica ou comercial da empresa),
cost (estudo ou planilha de custo), contract (contrato ou minuta), internal (gestão interna: fichas, atas, apresentações, fundiário, meio ambiente).
Escolha o tipo e, se houver, o subtipo; justifique em uma frase. Use só o caminho, o nome e o início do texto fornecidos.`;

export interface AnalysisOutcome { fileId: string; documents: number; chunks: number; skipped: string | null; embedded: number; pendingVectors: number; vectorsBlocked: string | null }

interface BuildContext { file: AnalysisFile; lot: string | null; section: string | null; folders: string[]; depth: number; docs: NewDocument[] }

/** Executor da tarefa analyze_file: extrai, classifica, versiona, elimina duplicidade, divide em trechos e indexa. */
@Injectable()
export class AnalyzeFile {
  private readonly log = new Logger('AnalyzeFile');

  constructor(
    @Inject(ANALYSIS_FILE_SOURCE) private readonly files: AnalysisFileSource,
    @Inject(CONTENT_READER) private readonly reader: ContentReader,
    @Inject(TEXT_EXTRACTOR) private readonly extractor: TextExtractor,
    @Inject(ARCHIVE_READER) private readonly archives: ArchiveReader,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(ANALYSIS_LIMITS) private readonly limits: AnalysisLimits,
    private readonly index: IndexChunks,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  async execute(fileId: string): Promise<AnalysisOutcome> {
    const file = await this.files.get(fileId);
    if (!file || file.state === 'removed') return { fileId, documents: 0, chunks: 0, skipped: 'arquivo removido do inventário', embedded: 0, pendingVectors: 0, vectorsBlocked: null };
    const eff = effectivePath(file.path, file.category);
    const ctx: BuildContext = { file, lot: eff.lot, section: eff.section, folders: eff.folders, depth: 0, docs: [] };
    const scope = analysisScope(file, this.limits);
    let bytes: Uint8Array | null = null;
    let hash = file.hash;
    if (scope.analyze) {
      bytes = await this.reader.read(file.absolutePath);
      hash ??= this.reader.sha256(bytes);
    }
    const before = { size: file.size, modifiedAt: file.modifiedAt, hash };

    if (!scope.analyze) {
      this.pushSkipped(ctx, null, '', file.name, file.extension, hash, scope.reason);
    } else if (costWorkbookScope(file, file.category as OpportunityCategory) !== null) {
      this.pushSkipped(ctx, null, '', file.name, file.extension, hash, 'planilha de custo: tratada pela extração da planilha de custo', 'cost');
    } else {
      await this.build(ctx, null, '', file.name, file.extension, bytes!, hash, scope.extractor);
    }

    const ids = await this.uow.run(async (tx) => {
      const ids = await this.documents.replaceFileDocuments(file.id, file.opportunityId, ctx.docs, tx);
      await this.files.markAnalyzed(file.id, before, tx);
      await this.reconcile(file.opportunityId, tx);
      const orphans = (await this.documents.orphanedCopies(file.opportunityId, tx)).filter((id) => id !== file.id);
      if (orphans.length) await this.queue.enqueueMany(ANALYZE_FILE_TASK, orphans.map((id) => ({ payload: { fileId: id }, key: analysisTaskKey(id) })), tx);
      return ids;
    });

    const indexed = await this.index.execute({ documentIds: ids, context: { opportunityId: file.opportunityId, fileId: file.id } });
    if (indexed.blocked) await this.documents.appendStatusDetail(ids.filter((_, i) => ctx.docs[i].chunks.length), `sem vetores de busca: ${indexed.blocked}`);
    return {
      fileId, documents: ctx.docs.length, chunks: ctx.docs.reduce((s, d) => s + d.chunks.length, 0),
      skipped: scope.analyze ? null : scope.reason, embedded: indexed.embedded, pendingVectors: indexed.pending, vectorsBlocked: indexed.blocked,
    };
  }

  private base(ctx: BuildContext, parentIndex: number | null, memberPath: string, name: string, extension: string, hash: string | null) {
    const f = ctx.file;
    return {
      parentIndex, memberPath, name, extension: extension.toLowerCase(), hash, section: ctx.section, lot: ctx.lot,
      deliveryDate: f.deliveryDate, revision: (memberPath ? revisionFromName(name) : null) ?? f.revision ?? revisionFromName(name),
    };
  }

  private pushSkipped(ctx: BuildContext, parentIndex: number | null, memberPath: string, name: string, extension: string, hash: string | null, reason: string, forcedKind?: DocumentKind) {
    const b = this.base(ctx, parentIndex, memberPath, name, extension, hash);
    const rule = classifyByRule({ section: ctx.section, name, folders: ctx.folders });
    const kind = forcedKind ?? rule.kind ?? 'internal';
    ctx.docs.push({
      ...b, kind, subtype: rule.subtype, classifiedBy: forcedKind || rule.kind ? 'rule' : 'default', familyKey: familyKey(kind, ctx.lot, name),
      textStatus: 'skipped', statusDetail: reason, language: null, pages: null, route: null, chunks: [],
    });
    return ctx.docs.length - 1;
  }

  private async build(ctx: BuildContext, parentIndex: number | null, memberPath: string, name: string, extension: string, bytes: Uint8Array, hash: string | null, extractor: ExtractorKind): Promise<void> {
    if (extractor === 'zip') {
      if (ctx.depth >= this.limits.zipMaxDepth) {
        this.pushSkipped(ctx, parentIndex, memberPath, name, extension, hash, `ZIP dentro de ZIP além de ${this.limits.zipMaxDepth} níveis`);
        return;
      }
      let listing;
      try {
        listing = await this.archives.entries(bytes, { maxFiles: this.limits.zipMaxFiles, maxBytes: this.limits.zipMaxBytes });
      } catch (e) {
        const i = this.pushSkipped(ctx, parentIndex, memberPath, name, extension, hash, (e as Error).message);
        ctx.docs[i].textStatus = 'failed';
        return;
      }
      const detail = `ZIP com ${listing.entries.length} arquivo(s)${listing.truncated ? `; ${listing.truncated}` : ''}`;
      const zipIndex = this.pushSkipped(ctx, parentIndex, memberPath, name, extension, hash, detail);
      ctx.depth++;
      for (const entry of listing.entries) {
        const entryName = entry.path.split('/').pop()!;
        const dot = entryName.lastIndexOf('.');
        const ext = dot > 0 ? entryName.slice(dot + 1).toLowerCase() : '';
        const childPath = memberPath ? `${memberPath}/${entry.path}` : entry.path;
        const scope = analysisScope({ extension: ext, size: entry.bytes.length }, this.limits);
        const childHash = this.reader.sha256(entry.bytes);
        if (!scope.analyze) this.pushSkipped(ctx, zipIndex, childPath, entryName, ext, childHash, scope.reason);
        else await this.build(ctx, zipIndex, childPath, entryName, ext, entry.bytes, childHash, scope.extractor);
      }
      ctx.depth--;
      return;
    }

    const b = this.base(ctx, parentIndex, memberPath, name, extension, hash);
    // Conteúdo idêntico já indexado na oportunidade: não extrai de novo; a conciliação decide o oficial.
    const existing = hash ? await this.documents.indexedWithHash(ctx.file.opportunityId, hash, ctx.file.id) : null;
    if (existing) {
      const rule = classifyByRule({ section: ctx.section, name, folders: ctx.folders });
      const kind = rule.kind ?? 'internal';
      ctx.docs.push({ ...b, kind, subtype: rule.subtype, classifiedBy: rule.kind ? 'rule' : 'default', familyKey: familyKey(kind, ctx.lot, name), textStatus: 'skipped', statusDetail: `mesmo conteúdo do documento ${existing}`, language: null, pages: null, route: null, chunks: [] });
      return;
    }

    let content;
    try {
      content = await this.extractor.extract(extractor, bytes, name);
    } catch (e) {
      const i = this.pushSkipped(ctx, parentIndex, memberPath, name, extension, hash, `falha na leitura: ${(e as Error).message}`);
      ctx.docs[i].textStatus = 'failed';
      return;
    }
    const chunks = chunkUnits(content.units);
    const { kind, subtype, classifiedBy, note } = await this.classify(ctx, memberPath, name, content.title, content.units.map((u) => u.text).join('\n').slice(0, 4000));
    const detail = [content.detail, note].filter(Boolean).join('; ') || null;
    ctx.docs.push({
      ...b, kind, subtype: subtype ?? (content.route ? 'route' : null), classifiedBy, familyKey: familyKey(kind, ctx.lot, name),
      textStatus: content.textStatus, statusDetail: detail, language: detectLanguage(content.units.map((u) => u.text).join('\n')),
      pages: content.pages, route: content.route, chunks,
    });
  }

  private async classify(ctx: BuildContext, memberPath: string, name: string, title: string, sample: string) {
    const rule = classifyByRule({ section: ctx.section, name, title, folders: ctx.folders });
    if (rule.kind) return { kind: rule.kind, subtype: rule.subtype, classifiedBy: 'rule' as const, note: null };
    if (!sample.trim()) return { kind: 'internal' as const, subtype: rule.subtype, classifiedBy: 'default' as const, note: 'sem seção conhecida nem texto: classificado como gestão interna' };
    try {
      const r = await this.gateway.structured('classify_document', {
        system: CLASSIFY_SYSTEM,
        prompt: `Caminho: ${ctx.file.path}${memberPath ? ` (dentro do ZIP: ${memberPath})` : ''}\nNome: ${name}\n\nInício do texto:\n${sample}`,
      }, CLASSIFICATION, { opportunityId: ctx.file.opportunityId, fileId: ctx.file.id });
      return { kind: r.kind, subtype: r.subtype ?? rule.subtype, classifiedBy: 'model' as const, note: null };
    } catch (e) {
      this.log.warn(`Classificação pelo modelo falhou (arquivo ${ctx.file.id}): ${(e as Error).message}`);
      return { kind: 'internal' as const, subtype: rule.subtype, classifiedBy: 'default' as const, note: `classificação pelo modelo indisponível: ${(e as Error).message}` };
    }
  }

  /** Duplicados e vigentes da oportunidade inteira, depois de cada análise. */
  private async reconcile(opportunityId: string, tx: Parameters<Parameters<UnitOfWork['run']>[0]>[0]) {
    await this.documents.lockOpportunity(opportunityId, tx);
    const rows = await this.documents.opportunityState(opportunityId, tx);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const dup = resolveDuplicates(rows);
    // O oficial passa a ter os trechos, se eles estavam no que virou duplicado.
    for (const r of rows) {
      const d = dup.get(r.id)!;
      const official = d.duplicateOf ? byId.get(d.duplicateOf) : null;
      if (official && r.chunkCount > 0 && official.chunkCount === 0) {
        await this.documents.moveChunks(r.id, official.id, tx);
        official.chunkCount = r.chunkCount;
        r.chunkCount = 0;
      }
    }
    const families = new Map<string, typeof rows>();
    for (const r of rows) if (!dup.get(r.id)!.duplicateOf) families.set(r.familyKey, [...(families.get(r.familyKey) ?? []), r]);
    const current = new Set<string>();
    for (const members of families.values()) for (const id of currentMembers(members)) current.add(id);
    const updates = rows.map((r) => {
      const d = dup.get(r.id)!;
      // Proposta entregue: o oficial também fica entregue quando a cópia entregue é um duplicado dele.
      const delivered = d.delivered || rows.some((x) => dup.get(x.id)!.duplicateOf === r.id && dup.get(x.id)!.delivered);
      return { id: r.id, duplicateOf: d.duplicateOf, isCurrent: d.duplicateOf ? current.has(d.duplicateOf) : current.has(r.id), delivered };
    }).filter((u) => { const r = byId.get(u.id)!; return r.duplicateOf !== u.duplicateOf || r.isCurrent !== u.isCurrent || r.delivered !== u.delivered; });
    if (updates.length) await this.documents.updateState(updates, tx);
  }
}
