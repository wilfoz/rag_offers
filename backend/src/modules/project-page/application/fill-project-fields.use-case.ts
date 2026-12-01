import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { IndexChunks } from '../../documents/application/index-chunks.use-case.js';
import { Reindex } from '../../documents/application/reindex.use-case.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { quoteMatches } from '../../model-gateway/domain/sourced-answer.js';
import { DOCUMENT_QUESTIONS, FIELD_SYSTEM } from '../domain/document-questions.js';
import {
  FILL_PROJECT_FIELDS_TASK, PROJECT_FIELD_REPOSITORY, PROJECT_SOURCE_READER, fillFieldsTaskKey,
  type ProjectFieldRepository, type ProjectPassage, type ProjectSourceReader,
} from './ports.js';

export const FIELD_PASSAGES = 8;

const FIELD = z.object({
  found: z.boolean(),
  value: z.string(),
  citations: z.array(z.object({ passage: z.number().int(), quote: z.string() })),
});

const label = (p: ProjectPassage) => [p.documentName + (p.memberPath ? ` › ${p.memberPath}` : ''), p.locator, p.revision ? `revisão ${p.revision}` : null, p.deliveryDate ? `remessa ${p.deliveryDate}` : null]
  .filter(Boolean).join(' · ');

/** Preenche os campos da página que só estão nos documentos do cliente: uma pergunta por campo, resposta com citação conferida. */
@Injectable()
export class FillProjectFields {
  constructor(
    @Inject(PROJECT_SOURCE_READER) private readonly sources: ProjectSourceReader,
    @Inject(PROJECT_FIELD_REPOSITORY) private readonly runs: ProjectFieldRepository,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    private readonly index: IndexChunks,
    private readonly reindex: Reindex,
  ) {}

  async request(opportunityId: string, scope: string) {
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const key = fillFieldsTaskKey(opportunityId, scope);
    const active = await this.queue.lastByKey(key);
    if (active && (active.status === 'pending' || active.status === 'running')) {
      const run = await this.runs.latestRun(opportunityId, scope);
      return { runId: run?.id ?? null, taskId: active.id, created: false };
    }
    const runId = await this.runs.createRun(opportunityId, scope);
    const { task } = await this.queue.enqueue(FILL_PROJECT_FIELDS_TASK, { runId }, { key, maxAttempts: 1 });
    await this.runs.setTask(runId, task.id);
    return { runId, taskId: task.id, created: true };
  }

  async execute(runId: string) {
    const run = await this.runs.run(runId);
    if (!run) throw new NotFoundError(`Preenchimento ${runId} não encontrado`);
    await this.runs.start(runId);
    try {
      const status = await this.reindex.status();
      const blocked = (await this.index.blocker()) ?? (status.index?.status === 'reindexing' ? 'reindexação em andamento' : null);
      if (blocked) throw new ConflictError(`Busca bloqueada: ${blocked}`);
      let found = 0, rejected = 0;
      const context = { projectFieldRunId: runId, opportunityId: run.opportunityId };
      for (const q of DOCUMENT_QUESTIONS) {
        const { vectors, model } = await this.gateway.embed([q.question], 'query', { ...context, query: true });
        const passages = await this.sources.searchClientPassages(vectors[0], model, run.opportunityId, run.scope, FIELD_PASSAGES);
        if (!passages.length) {
          await this.runs.saveField(runId, { key: q.key, found: false, value: null, reason: 'nenhum trecho dos documentos do cliente', documentId: null, chunkId: null, locator: null, quote: null });
          continue;
        }
        const prompt = `Pergunta: ${q.question}\n\n` + passages.map((p, i) => `[${i + 1}] ${label(p)}\n${p.content}`).join('\n\n');
        const out = await this.gateway.structured('extract_project_field', { system: FIELD_SYSTEM, prompt }, FIELD, { ...context, field: q.key });
        const valid = out.citations.filter((c) => passages[c.passage - 1] && quoteMatches(passages[c.passage - 1].content, c.quote));
        rejected += out.citations.length - valid.length;
        if (out.found && out.value.trim() && valid.length) {
          const c = valid[0], p = passages[c.passage - 1];
          await this.runs.saveField(runId, { key: q.key, found: true, value: out.value.trim(), reason: null, documentId: p.documentId, chunkId: p.chunkId, locator: p.locator, quote: c.quote.trim() });
          found++;
        } else {
          const reason = out.found && out.value.trim() ? 'citação do modelo não conferiu com o trecho: valor descartado' : 'não encontrado nos documentos do cliente';
          await this.runs.saveField(runId, { key: q.key, found: false, value: null, reason, documentId: null, chunkId: null, locator: null, quote: null });
        }
      }
      await this.runs.finish(runId, { fields: DOCUMENT_QUESTIONS.length, found, rejected });
      return { runId, found, rejected };
    } catch (e) {
      await this.runs.fail(runId, e instanceof Error ? e.message : String(e));
      throw e;
    }
  }
}
