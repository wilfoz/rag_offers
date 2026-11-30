import { Inject, Injectable } from '@nestjs/common';
import { ModelGatewayFactory } from '../../model-gateway/application/model-gateway.service.js';
import { MODEL_CALL_LOG, MODEL_GATEWAY, type ModelCallLog, type ModelGateway } from '../../model-gateway/application/ports.js';
import type { ProviderName } from '../../model-gateway/domain/model-task.js';
import { parseFilters } from '../domain/search-filters.js';
import { scoreAnswer, summarize, type EvalAnswer, type EvalQuestion, type ProviderSummary } from '../domain/provider-comparison.js';
import { PASSAGE_LIMIT } from './ask-question.use-case.js';
import { PASSAGE_SEARCH, type PassageSearch } from './ports.js';

export interface ProviderSpec { provider: ProviderName; model: string }
export interface OpportunityLookup { idByFolder(folder: string): Promise<string | null> }
export const OPPORTUNITY_LOOKUP = Symbol('OPPORTUNITY_LOOKUP');

/**
 * Roda o conjunto de perguntas da tarefa answer_with_sources em cada provedor: os mesmos trechos para todos
 * (a busca não depende do provedor) e, por provedor, acerto, presença de citação, tokens e tempo.
 */
@Injectable()
export class CompareProviders {
  constructor(
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(PASSAGE_SEARCH) private readonly search: PassageSearch,
    @Inject(MODEL_CALL_LOG) private readonly calls: ModelCallLog,
    @Inject(OPPORTUNITY_LOOKUP) private readonly opportunities: OpportunityLookup,
    private readonly factory: ModelGatewayFactory,
  ) {}

  async execute(questions: EvalQuestion[], providers: ProviderSpec[], runId: string) {
    const prepared = [];
    for (const q of questions) {
      const opportunityId = await this.opportunities.idByFolder(q.opportunity);
      const { filters } = parseFilters({ opportunityIds: opportunityId ? [opportunityId] : [] });
      const { vectors, model } = await this.gateway.embed([q.question], 'query', { evalRun: runId });
      const passages = opportunityId ? await this.search.search(vectors[0], model, filters, PASSAGE_LIMIT) : [];
      prepared.push({ q, opportunityId, passages });
    }
    const summaries: ProviderSummary[] = [];
    const details: { provider: string; model: string; questionId: string; answer: EvalAnswer; score: ReturnType<typeof scoreAnswer> }[] = [];
    for (const spec of providers) {
      const gateway = this.factory.withChatTask('answer_with_sources', spec);
      const answers: EvalAnswer[] = [];
      for (const { q, opportunityId, passages } of prepared) {
        const context = { evalRun: runId, provider: spec.provider, questionId: q.id };
        const started = Date.now();
        let a: EvalAnswer;
        if (!opportunityId) {
          a = { found: false, answer: '', citations: [], durationMs: 0, inputTokens: 0, outputTokens: 0, error: `oportunidade não inventariada: ${q.opportunity}` };
        } else {
          try {
            const r = await gateway.answerWithSources(q.question, passages.map((p, i) => ({ number: i + 1, text: p.content, label: `${p.filePath} · ${p.locator}` })), context);
            a = { found: r.found, answer: r.answer, citations: r.citations.map((c) => ({ documentName: passages[c.passage - 1].documentName })), durationMs: Date.now() - started, inputTokens: 0, outputTokens: 0, error: null };
          } catch (e) {
            a = { found: false, answer: '', citations: [], durationMs: Date.now() - started, inputTokens: 0, outputTokens: 0, error: (e as Error).message };
          }
          const logged = await this.calls.list({ context, limit: 10 });
          a.inputTokens = logged.reduce((s, c) => s + (c.inputTokens ?? 0), 0);
          a.outputTokens = logged.reduce((s, c) => s + (c.outputTokens ?? 0), 0);
        }
        answers.push(a);
        details.push({ provider: spec.provider, model: spec.model, questionId: q.id, answer: a, score: scoreAnswer(q, a) });
      }
      summaries.push(summarize(spec.provider, spec.model, questions, answers));
    }
    return { runId, questions: questions.length, validated: questions.filter((q) => q.validated).length, summaries, details };
  }
}
