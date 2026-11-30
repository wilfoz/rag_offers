import { Inject, Injectable } from '@nestjs/common';
import { z, type ZodType } from 'zod';
import { validateTasksConfig, type ChatTask, type ChatTaskConfig, type ProviderName } from '../domain/model-task.js';
import { verifyAnswer, type Passage, type VerifiedAnswer } from '../domain/sourced-answer.js';
import {
  CHAT_PROVIDERS, EMBEDDING_PROVIDERS, MODEL_CALL_LOG, MODEL_SETTINGS, ModelConfigurationError, ModelOutputError, ModelRefusalError,
  type CallStatus, type ChatProvider, type EmbeddingProvider, type ModelCallLog, type ModelGateway, type ModelSettings, type TokenUsage,
} from './ports.js';

const SOURCED_ANSWER = z.object({
  found: z.boolean().describe('Verdadeiro só se os trechos respondem à pergunta'),
  answer: z.string().describe('Resposta em português, curta, só com o que está nos trechos'),
  citations: z.array(z.object({
    passage: z.number().int().describe('Número do trecho, como em [3]'),
    quote: z.string().describe('Texto copiado literalmente do trecho, no idioma original'),
  })),
});

const ANSWER_SYSTEM = `Você responde perguntas de orçamentistas sobre propostas de construção de linhas de transmissão, usando só os trechos de documentos fornecidos.
Regras:
- Responda em português, de forma direta, marcando no texto cada informação com o número do trecho entre colchetes, como [2].
- Toda afirmação precisa de citação: o número do trecho e um texto copiado literalmente dele, no idioma original (português ou espanhol), curto o bastante para localizar a informação.
- Se os trechos não trazem a resposta, devolva found = false, answer vazio e nenhuma citação. Nunca estime valores, preços, prazos ou quantidades.
- Não misture oportunidades, clientes ou revisões diferentes numa mesma resposta: se os trechos forem de mais de uma, diga de qual é cada informação.`;

const TRANSLATION = z.object({ text: z.string() });

/** Implementação da porta ModelGateway: escolhe o provedor de cada tarefa, valida a saída e registra cada chamada. */
@Injectable()
export class ModelGatewayService implements ModelGateway {
  private readonly chatProviders: Map<ProviderName, ChatProvider>;
  private readonly embeddingProviders: Map<ProviderName, EmbeddingProvider>;

  constructor(
    @Inject(MODEL_SETTINGS) private readonly settings: ModelSettings,
    @Inject(CHAT_PROVIDERS) chatProviders: ChatProvider[],
    @Inject(EMBEDDING_PROVIDERS) embeddingProviders: EmbeddingProvider[],
    @Inject(MODEL_CALL_LOG) private readonly log: ModelCallLog,
  ) {
    this.chatProviders = new Map(chatProviders.map((p) => [p.name, p]));
    this.embeddingProviders = new Map(embeddingProviders.map((p) => [p.name, p]));
  }

  status() {
    return { source: this.settings.source, errors: validateTasksConfig(this.settings.config, this.settings.credentials), tasks: this.settings.config, credentials: this.settings.credentials };
  }

  private assertTask(task: string, provider: ProviderName) {
    const errors = this.status().errors.filter((e) => e.startsWith(`Tarefa ${task}:`) || e.startsWith('Tarefa desconhecida'));
    if (errors.length) throw new ModelConfigurationError(errors.join('; '));
    void provider;
  }

  async structured<T>(task: ChatTask, input: { system: string; prompt: string }, schema: ZodType<T>, context: Record<string, unknown> = {}): Promise<T> {
    const cfg = this.settings.config.chat[task];
    this.assertTask(task, cfg.provider);
    const provider = this.chatProviders.get(cfg.provider);
    if (!provider) throw new ModelConfigurationError(`Provedor ${cfg.provider} sem adaptador`);
    let lastIssue = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      const prompt = attempt === 1 ? input.prompt
        : `${input.prompt}\n\nA resposta anterior não atendeu ao esquema (${lastIssue}). Responda de novo, seguindo o esquema.`;
      const started = new Date();
      let status: CallStatus = 'succeeded';
      let usage: TokenUsage = { inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null };
      let error: string | null = null;
      try {
        const r = await provider.complete({ model: cfg.model, effort: cfg.effort, maxTokens: cfg.maxTokens, system: input.system, prompt, schema });
        usage = r.usage;
        if (r.refusal) { status = 'refused'; error = r.refusal; throw new ModelRefusalError(r.refusal); }
        const parsed = schema.safeParse(r.output);
        if (parsed.success) return parsed.data;
        status = 'invalid_output';
        lastIssue = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || 'raiz'}: ${i.message}`).join('; ');
        error = lastIssue;
      } catch (e) {
        if (status === 'succeeded') { status = 'failed'; error = (e as Error).message; }
        if (status !== 'invalid_output') throw e;
      } finally {
        await this.log.record({
          task, provider: cfg.provider, model: cfg.model, attempt, status, startedAt: started, durationMs: Date.now() - started.getTime(),
          inputChars: input.system.length + prompt.length, error, context, ...usage,
        });
      }
    }
    throw new ModelOutputError(`A resposta da tarefa ${task} não atendeu ao esquema: ${lastIssue}`);
  }

  async answerWithSources(question: string, passages: (Passage & { label: string })[], context: Record<string, unknown> = {}): Promise<VerifiedAnswer> {
    if (!passages.length) return { found: false, answer: '', citations: [], rejected: [] };
    const prompt = `Trechos:\n\n${passages.map((p) => `[${p.number}] ${p.label}\n${p.text}`).join('\n\n')}\n\nPergunta: ${question}`;
    const raw = await this.structured('answer_with_sources', { system: ANSWER_SYSTEM, prompt }, SOURCED_ANSWER, context);
    return verifyAnswer(raw, passages);
  }

  async translate(text: string, target: 'es' | 'pt', context: Record<string, unknown> = {}): Promise<string> {
    const language = target === 'es' ? 'espanhol' : 'português';
    const r = await this.structured('translate_answer', {
      system: `Traduza para o ${language} o texto do orçamentista, mantendo números, unidades, nomes próprios e marcas de citação como [1] exatamente como estão.`,
      prompt: text,
    }, TRANSLATION, context);
    return r.text;
  }

  embeddingModel() {
    return { model: this.settings.config.embedding.model, dimension: this.settings.config.embedding.dimension };
  }

  async embed(texts: string[], purpose: 'document' | 'query', context: Record<string, unknown> = {}) {
    const cfg = this.settings.config.embedding;
    this.assertTask('embed_documents', cfg.provider);
    const provider = this.embeddingProviders.get(cfg.provider);
    if (!provider) throw new ModelConfigurationError(`O provedor ${cfg.provider} não oferece embeddings`);
    const started = new Date();
    let status: CallStatus = 'succeeded';
    let error: string | null = null;
    let tokens: number | null = null;
    try {
      const r = await provider.embed({ model: cfg.model, dimension: cfg.dimension, texts, purpose });
      tokens = r.tokens;
      if (r.vectors.length !== texts.length || r.vectors.some((v) => v.length !== cfg.dimension)) {
        status = 'invalid_output';
        error = `Esperados ${texts.length} vetores de ${cfg.dimension} dimensões`;
        throw new ModelOutputError(error);
      }
      return { vectors: r.vectors.map(normalizeVector), model: cfg.model, dimension: cfg.dimension, tokens };
    } catch (e) {
      if (status === 'succeeded') { status = 'failed'; error = (e as Error).message; }
      throw e;
    } finally {
      await this.log.record({
        task: 'embed_documents', provider: cfg.provider, model: cfg.model, attempt: 1, status, startedAt: started,
        durationMs: Date.now() - started.getTime(), inputChars: texts.reduce((s, t) => s + t.length, 0), error, context,
        inputTokens: tokens, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null,
      });
    }
  }
}

/** Vetor de norma 1 (as dimensões reduzidas do Gemini não vêm normalizadas). */
export function normalizeVector(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}

/** Camadas de modelos com a configuração de uma tarefa trocada, para comparar provedores no mesmo conjunto de testes. */
@Injectable()
export class ModelGatewayFactory {
  constructor(
    @Inject(MODEL_SETTINGS) private readonly settings: ModelSettings,
    @Inject(CHAT_PROVIDERS) private readonly chat: ChatProvider[],
    @Inject(EMBEDDING_PROVIDERS) private readonly embedding: EmbeddingProvider[],
    @Inject(MODEL_CALL_LOG) private readonly log: ModelCallLog,
  ) {}

  withChatTask(task: ChatTask, override: { provider: ProviderName; model: string; effort?: ChatTaskConfig['effort'] }): ModelGateway {
    const config = { ...this.settings.config, chat: { ...this.settings.config.chat, [task]: { ...this.settings.config.chat[task], ...override } } };
    return new ModelGatewayService({ ...this.settings, config, source: `${this.settings.source} + comparação` }, this.chat, this.embedding, this.log);
  }
}
