// Adaptadores LangChain dos provedores: o único lugar do sistema que importa LangChain.
import { ChatAnthropic } from '@langchain/anthropic';
import type { AIMessage } from '@langchain/core/messages';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import type { ChatProvider, ChatRequest, ChatResult, EmbeddingProvider, TokenUsage } from '../application/ports.js';

/** Modelos que aceitam o fallback do servidor em caso de recusa (server-side fallback). */
const SERVER_FALLBACK_MODELS = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5-[12])$/;

function usageOf(raw: AIMessage | undefined): TokenUsage {
  const u = raw?.usage_metadata;
  return {
    inputTokens: u?.input_tokens ?? null, outputTokens: u?.output_tokens ?? null,
    cacheReadTokens: u?.input_token_details?.cache_read ?? null, cacheWriteTokens: u?.input_token_details?.cache_creation ?? null,
  };
}

type StructuredResult = { raw: AIMessage; parsed: unknown };

export class AnthropicChatProvider implements ChatProvider {
  readonly name = 'anthropic' as const;

  constructor(private readonly apiKey: string) {}

  async complete(req: ChatRequest): Promise<ChatResult> {
    const fallback = SERVER_FALLBACK_MODELS.test(req.model);
    const llm = new ChatAnthropic({
      model: req.model, apiKey: this.apiKey, maxTokens: req.maxTokens,
      ...(req.effort ? { outputConfig: { effort: req.effort } } : {}),
      // Em caso de recusa, o servidor repete o pedido num modelo de reserva escolhido pela categoria.
      ...(fallback ? { betas: ['server-side-fallback-2026-07-01' as never], invocationKwargs: { fallbacks: 'default' } } : {}),
    });
    // jsonSchema → output_config.format: o modelo padrão recusa o uso forçado de ferramenta.
    const structured = llm.withStructuredOutput(req.schema as never, { method: 'jsonSchema', includeRaw: true });
    const r = (await structured.invoke([new SystemMessage(req.system), new HumanMessage(req.prompt)])) as unknown as StructuredResult;
    const meta = (r.raw?.response_metadata ?? {}) as { stop_reason?: string; stop_details?: { category?: string | null } };
    const refusal = meta.stop_reason === 'refusal' ? (meta.stop_details?.category ?? 'sem categoria') : null;
    return { output: r.parsed ?? null, refusal, usage: usageOf(r.raw) };
  }
}

export class GeminiChatProvider implements ChatProvider {
  readonly name = 'gemini' as const;

  constructor(private readonly apiKey: string) {}

  async complete(req: ChatRequest): Promise<ChatResult> {
    const llm = new ChatGoogleGenerativeAI({ model: req.model, apiKey: this.apiKey, maxOutputTokens: req.maxTokens });
    const structured = llm.withStructuredOutput(req.schema as never, { method: 'jsonSchema', includeRaw: true });
    const r = (await structured.invoke([new SystemMessage(req.system), new HumanMessage(req.prompt)])) as unknown as StructuredResult;
    return { output: r.parsed ?? null, refusal: null, usage: usageOf(r.raw) };
  }
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'gemini' as const;

  constructor(private readonly apiKey: string) {}

  async embed(req: { model: string; dimension: number; texts: string[]; purpose: 'document' | 'query' }) {
    const embeddings = new GoogleGenerativeAIEmbeddings({
      model: req.model, apiKey: this.apiKey, outputDimensionality: req.dimension,
      taskType: (req.purpose === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT') as never,
    });
    const vectors = req.purpose === 'query' && req.texts.length === 1 ? [await embeddings.embedQuery(req.texts[0])] : await embeddings.embedDocuments(req.texts);
    return { vectors, tokens: null };
  }
}
