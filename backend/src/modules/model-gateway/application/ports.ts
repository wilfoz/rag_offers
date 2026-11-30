import type { ZodType } from 'zod';
import { UnavailableError } from '../../../shared/errors/application-errors.js';
import type { ChatTask, Effort, ModelTasksConfig, ProviderName } from '../domain/model-task.js';
import type { Passage, VerifiedAnswer } from '../domain/sourced-answer.js';

export interface TokenUsage { inputTokens: number | null; outputTokens: number | null; cacheReadTokens: number | null; cacheWriteTokens: number | null }

export interface ChatRequest {
  model: string;
  effort?: Effort;
  maxTokens: number;
  system: string;
  prompt: string;
  schema: ZodType;
}

export interface ChatResult {
  /** Saída já interpretada como JSON (ainda não validada pelo esquema). */
  output: unknown;
  /** Categoria da recusa do modelo, quando ele recusou. */
  refusal: string | null;
  usage: TokenUsage;
}

/** Adaptador de um provedor de modelos de linguagem. Só a infraestrutura deste módulo importa LangChain. */
export interface ChatProvider {
  readonly name: ProviderName;
  complete(request: ChatRequest): Promise<ChatResult>;
}

export interface EmbeddingProvider {
  readonly name: ProviderName;
  embed(request: { model: string; dimension: number; texts: string[]; purpose: 'document' | 'query' }): Promise<{ vectors: number[][]; tokens: number | null }>;
}

export type CallStatus = 'succeeded' | 'invalid_output' | 'refused' | 'failed';

export interface ModelCallEntry extends Partial<TokenUsage> {
  task: string; provider: string; model: string; attempt: number; status: CallStatus; startedAt: Date; durationMs: number;
  inputChars: number; error: string | null; context: Record<string, unknown>;
}

export interface ModelCallLog {
  record(entry: ModelCallEntry): Promise<void>;
  list(filter: { context?: Record<string, unknown>; limit?: number }): Promise<(ModelCallEntry & { id: string })[]>;
}

/** Configuração das tarefas e credenciais disponíveis. */
export interface ModelSettings {
  config: ModelTasksConfig;
  credentials: Partial<Record<ProviderName, boolean>>;
  /** Origem da configuração (padrão, MODEL_TASKS ou MODEL_TASKS_FILE). */
  source: string;
}

/** Porta pública da camada de modelos: a única que os demais módulos usam. */
export interface ModelGateway {
  /** Saída estruturada validada pelo esquema; repete uma vez se a resposta não atender ao esquema. */
  structured<T>(task: ChatTask, input: { system: string; prompt: string }, schema: ZodType<T>, context?: Record<string, unknown>): Promise<T>;
  /** Resposta com citações conferidas contra os trechos; sem citação válida, a informação é dada como não encontrada. */
  answerWithSources(question: string, passages: (Passage & { label: string })[], context?: Record<string, unknown>): Promise<VerifiedAnswer>;
  translate(text: string, target: 'es' | 'pt', context?: Record<string, unknown>): Promise<string>;
  embed(texts: string[], purpose: 'document' | 'query', context?: Record<string, unknown>): Promise<{ vectors: number[][]; model: string; dimension: number; tokens: number | null }>;
  embeddingModel(): { model: string; dimension: number };
  status(): { source: string; errors: string[]; tasks: ModelTasksConfig; credentials: Partial<Record<ProviderName, boolean>> };
}

export const MODEL_GATEWAY = Symbol('MODEL_GATEWAY');
export const CHAT_PROVIDERS = Symbol('CHAT_PROVIDERS');
export const EMBEDDING_PROVIDERS = Symbol('EMBEDDING_PROVIDERS');
export const MODEL_CALL_LOG = Symbol('MODEL_CALL_LOG');
export const MODEL_SETTINGS = Symbol('MODEL_SETTINGS');

/** A resposta não atendeu ao esquema nem na repetição. */
export class ModelOutputError extends Error {
  constructor(message: string) { super(message); this.name = 'ModelOutputError'; }
}

/** O modelo recusou o pedido. */
export class ModelRefusalError extends Error {
  constructor(readonly category: string) { super(`O modelo recusou o pedido (${category})`); this.name = 'ModelRefusalError'; }
}

/** Configuração inválida ou provedor sem credencial. */
export class ModelConfigurationError extends UnavailableError {
  constructor(message: string) { super(message); this.name = 'ModelConfigurationError'; }
}
