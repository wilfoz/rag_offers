import { Inject, Injectable } from '@nestjs/common';
import { fileInRoot } from '../../../shared/domain/file-paths.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../../../shared/application/unit-of-work.port.js';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import type { OpportunityFile } from '../domain/entities.js';
import { attachmentSituation, type AttachmentSituation, type AttachmentStatus } from '../domain/proposal-document.js';
import { OpportunityQueries } from './opportunity-queries.js';
import {
  FILE_HASHER, PROPOSAL_DOCUMENT_REPOSITORY, PROPOSAL_DOCUMENT_SETTINGS,
  type AttachmentRecord, type FileHasher, type ProposalDocumentRepository, type ProposalDocumentSettings,
} from './ports.js';
import { ANALYZE_FILE_TASK, analysisTaskKey } from './task-types.js';

export interface ElsewhereRef { opportunityId: string; folder: string }

/** Documento anexado como a página o mostra. */
export interface ProposalDocumentView {
  fileId: string; path: string; name: string; section: string | null; revision: string | null; deliveryDate: string | null;
  attachedAt: Date | null; origin: 'user' | 'migration' | null;
  status: AttachmentStatus; date: Date | null; detail: string | null;
  /** Outras oportunidades em que o mesmo conteúdo já foi analisado (só informativo). */
  alsoAnalyzedIn: ElsewhereRef[];
}

export interface AttachResult extends ProposalDocumentView { queued: boolean; alreadyAttached: boolean }

export interface ProposalDocumentsSummary {
  attached: number; analyzed: number; queued: number; pending: number; failed: number; outOfScope: number; removed: number;
}

const READ_ERROR = 'não foi possível ler o arquivo para conferir o conteúdo';

export function summarize(docs: Pick<ProposalDocumentView, 'status'>[]): ProposalDocumentsSummary {
  const n = (...s: AttachmentStatus[]) => docs.filter((d) => s.includes(d.status)).length;
  return {
    attached: docs.length, analyzed: n('analyzed', 'same_content'), queued: n('queued', 'analyzing'), pending: n('to_analyze', 'changed', 'unreadable'),
    failed: n('failed'), outOfScope: n('out_of_scope', 'cloud_only'), removed: n('removed'),
  };
}

/**
 * Documentos da proposta (add-proposal-documents): o orçamentista anexa arquivos já inventariados da oportunidade e só
 * eles entram na fila de análise. Nada é copiado nem alterado nas pastas.
 */
@Injectable()
export class ProposalDocuments {
  constructor(
    private readonly opportunities: OpportunityQueries,
    @Inject(PROPOSAL_DOCUMENT_REPOSITORY) private readonly repo: ProposalDocumentRepository,
    @Inject(FILE_HASHER) private readonly hasher: FileHasher,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(PROPOSAL_DOCUMENT_SETTINGS) private readonly settings: ProposalDocumentSettings,
  ) {}

  async list(opportunityId: string): Promise<{ documents: ProposalDocumentView[]; summary: ProposalDocumentsSummary }> {
    await this.opportunities.get(opportunityId);
    const records = await this.repo.records(opportunityId, { attachedOnly: true });
    const elsewhere = await this.elsewhere(opportunityId, records.map((r) => r.hash ?? r.analyzedHash));
    const documents = records.map((r) => this.view(r, attachmentSituation(r), elsewhere));
    return { documents, summary: summarize(documents) };
  }

  /** Arquivos da oportunidade com a marca de anexado e a situação da análise (lista do diálogo "Anexar documentos"). */
  async files(opportunityId: string, includeRemoved = false): Promise<(OpportunityFile & { attached: boolean; attachment: Pick<AttachmentSituation, 'status' | 'date' | 'detail'> })[]> {
    const files = await this.opportunities.listFiles(opportunityId, includeRemoved);
    const byId = new Map((await this.repo.records(opportunityId)).map((r) => [r.fileId, r]));
    return files.map((f) => {
      const r = byId.get(f.id);
      const s = r ? attachmentSituation(r) : attachmentSituation({ ...f, task: null, document: null });
      return { ...f, attached: !!r?.attachedAt, attachment: { status: s.status, date: s.date, detail: s.detail } };
    });
  }

  async attach(opportunityId: string, rawIds: string[]): Promise<{ results: AttachResult[]; refused: { fileId: string; path: string; reason: string }[]; queued: number; unchecked: number }> {
    const opportunity = await this.opportunities.get(opportunityId);
    const ids = [...new Set((rawIds ?? []).map(String))];
    if (!ids.length) throw new InvalidInputError('Escolha ao menos um arquivo para anexar.');
    const invalid = ids.find((i) => !/^\d+$/.test(i));
    if (invalid) throw new InvalidInputError(`Arquivo inválido: ${invalid}`);
    const owners = await this.repo.owners(ids);
    const missing = ids.find((i) => !owners.has(i));
    if (missing) throw new NotFoundError(`Arquivo ${missing} não encontrado`);
    const foreign = ids.find((i) => owners.get(i) !== opportunity.id);
    if (foreign) throw new InvalidInputError(`O arquivo ${foreign} pertence a outra oportunidade; nenhum arquivo foi anexado.`);

    const records = await this.repo.records(opportunity.id, { fileIds: ids });
    const refused = records.filter((r) => r.state === 'removed')
      .map((r) => ({ fileId: r.fileId, path: r.path, reason: 'removido da pasta no último inventário' }));
    const candidates = records.filter((r) => r.state !== 'removed');

    // Confere o conteúdo dos que vão para a fila, dentro do orçamento de tempo; o restante é conferido pela análise.
    const started = Date.now();
    let unchecked = 0;
    const sameContent = new Map<string, string>();
    for (const r of candidates) {
      if (!attachmentSituation(r).needsAnalysis) continue;
      if (!r.hash) {
        if (Date.now() - started >= this.settings.hashBudgetMs) { unchecked++; continue; }
        const abs = fileInRoot(opportunity.rootFolder, opportunity.folder, r.path);
        const hash = abs ? await this.hasher.sha256(abs) : null;
        if (!hash) { r.readError = READ_ERROR; continue; }
        r.hash = hash;
        await this.repo.saveHash(r.fileId, hash);
      }
      const same = await this.repo.sameContent(opportunity.id, r.hash, r.fileId);
      if (same) sameContent.set(r.fileId, same);
    }
    const toQueue = candidates.filter((r) => attachmentSituation(r).needsAnalysis);
    const elsewhere = await this.elsewhere(opportunity.id, toQueue.map((r) => r.hash));

    const { attachedNow, queued } = await this.uow.run(async (tx) => {
      const attachedNow = new Set(await this.repo.attach(opportunity.id, candidates.map((r) => r.fileId), tx));
      const queued = await this.queue.enqueueMany(ANALYZE_FILE_TASK, toQueue.map((r) => ({ payload: { fileId: r.fileId }, key: analysisTaskKey(r.fileId) })), tx);
      return { attachedNow, queued };
    });

    const now = new Date();
    const results = candidates.map((r): AttachResult => {
      const s = attachmentSituation(r);
      const view = this.view({ ...r, attachedAt: r.attachedAt ?? now, origin: r.origin ?? 'user' }, s, s.needsAnalysis ? elsewhere : new Map());
      if (s.needsAnalysis) {
        // O que vai para a fila: cópia de conteúdo já analisado, arquivo ilegível na conferência, alterado ou novo.
        if (sameContent.has(r.fileId)) Object.assign(view, { status: 'same_content', detail: sameContent.get(r.fileId) });
        else if (s.status !== 'unreadable' && s.status !== 'changed') Object.assign(view, { status: 'queued', detail: null, date: null });
      }
      return { ...view, queued: s.needsAnalysis, alreadyAttached: !attachedNow.has(r.fileId) };
    });
    return { results, refused, queued, unchecked };
  }

  async detach(opportunityId: string, fileId: string): Promise<{ detached: true; cancelled: number }> {
    const opportunity = await this.opportunities.get(opportunityId);
    if (!/^\d+$/.test(fileId)) throw new NotFoundError(`Arquivo ${fileId} não encontrado`);
    return this.uow.run(async (tx) => {
      if (!(await this.repo.detach(opportunity.id, fileId, tx))) throw new NotFoundError('O arquivo não está anexado à proposta.');
      // A análise pendente é cancelada; a concluída fica para consulta.
      const cancelled = await this.queue.cancelPending([analysisTaskKey(fileId)], tx);
      return { detached: true as const, cancelled };
    });
  }

  private async elsewhere(opportunityId: string, hashes: (string | null)[]): Promise<Map<string, ElsewhereRef[]>> {
    const found = await this.repo.analyzedElsewhere(opportunityId, [...new Set(hashes.filter((h): h is string => !!h))]);
    const out = new Map<string, ElsewhereRef[]>();
    for (const e of found) out.set(e.hash, [...(out.get(e.hash) ?? []), { opportunityId: e.opportunityId, folder: e.folder }]);
    return out;
  }

  private view(r: AttachmentRecord, s: AttachmentSituation, elsewhere: Map<string, ElsewhereRef[]>): ProposalDocumentView {
    const hash = r.hash ?? r.analyzedHash;
    return {
      fileId: r.fileId, path: r.path, name: r.name, section: r.section, revision: r.revision, deliveryDate: r.deliveryDate,
      attachedAt: r.attachedAt, origin: r.origin, status: s.status, date: s.date, detail: s.detail,
      alsoAnalyzedIn: (hash && elsewhere.get(hash)) || [],
    };
  }
}
