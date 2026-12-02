/** Tarefas da camada de modelos e a configuração de provedor e modelo de cada uma. */

export type ProviderName = 'anthropic' | 'gemini';
export const PROVIDERS: ProviderName[] = ['anthropic', 'gemini'];

export type ChatTask = 'classify_document' | 'answer_with_sources' | 'translate_answer' | 'extract_requirements' | 'assess_compliance' | 'describe_change_effect' | 'extract_project_field' | 'suggest_price_mapping' | 'propose_form_risks' | 'extract_quote' | 'normalize_quote_items';
export type EmbeddingTask = 'embed_documents';
export type ModelTask = ChatTask | EmbeddingTask;
export const CHAT_TASKS: ChatTask[] = ['classify_document', 'answer_with_sources', 'translate_answer', 'extract_requirements', 'assess_compliance', 'describe_change_effect', 'extract_project_field', 'suggest_price_mapping', 'propose_form_risks', 'extract_quote', 'normalize_quote_items'];

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface ChatTaskConfig {
  provider: ProviderName;
  model: string;
  /** Profundidade do raciocínio (Anthropic); sempre explícita. */
  effort?: Effort;
  maxTokens: number;
}

export interface EmbeddingTaskConfig {
  provider: ProviderName;
  model: string;
  dimension: number;
}

export interface ModelTasksConfig {
  chat: Record<ChatTask, ChatTaskConfig>;
  embedding: EmbeddingTaskConfig;
}

export const DEFAULT_TASKS: ModelTasksConfig = {
  chat: {
    classify_document: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'low', maxTokens: 2000 },
    answer_with_sources: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 8000 },
    translate_answer: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'low', maxTokens: 4000 },
    // Análise do RFP (add-rfp-analysis).
    extract_requirements: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16000 },
    assess_compliance: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 8000 },
    describe_change_effect: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'low', maxTokens: 4000 },
    // Página do projeto (add-project-page).
    extract_project_field: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'low', maxTokens: 4000 },
    // Planilha de preços e cronograma no modelo do cliente (add-proposal-assembly).
    suggest_price_mapping: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16000 },
    // Fichas FI.ELN.GEN-06.06 (add-opportunity-forms).
    propose_form_risks: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16000 },
    // Cotações de fornecedores (add-supplier-quote-ranking).
    extract_quote: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16000 },
    normalize_quote_items: { provider: 'anthropic', model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16000 },
  },
  embedding: { provider: 'gemini', model: 'gemini-embedding-001', dimension: 1536 },
};

/** Junta a configuração informada (parcial) ao padrão. */
export function mergeTasksConfig(override: unknown): ModelTasksConfig {
  const o = (override ?? {}) as { chat?: Partial<Record<string, Partial<ChatTaskConfig>>>; embedding?: Partial<EmbeddingTaskConfig> };
  const chat = { ...DEFAULT_TASKS.chat };
  for (const [task, cfg] of Object.entries(o.chat ?? {})) {
    chat[task as ChatTask] = { ...(DEFAULT_TASKS.chat[task as ChatTask] ?? {}), ...cfg } as ChatTaskConfig;
  }
  return { chat, embedding: { ...DEFAULT_TASKS.embedding, ...(o.embedding ?? {}) } };
}

/** Motivos de recusa da configuração: tarefa desconhecida, provedor sem cadastro ou sem credencial, valores inválidos. */
export function validateTasksConfig(config: ModelTasksConfig, credentials: Partial<Record<ProviderName, boolean>>): string[] {
  const errors: string[] = [];
  const checkProvider = (task: string, provider: string) => {
    if (!PROVIDERS.includes(provider as ProviderName)) errors.push(`Tarefa ${task}: provedor "${provider}" não cadastrado (${PROVIDERS.join(', ')})`);
    else if (!credentials[provider as ProviderName]) errors.push(`Tarefa ${task}: o provedor ${provider} não tem credencial configurada`);
  };
  for (const [task, cfg] of Object.entries(config.chat)) {
    if (!CHAT_TASKS.includes(task as ChatTask)) { errors.push(`Tarefa desconhecida: ${task}`); continue; }
    checkProvider(task, cfg.provider);
    if (!cfg.model?.trim()) errors.push(`Tarefa ${task}: informe o modelo`);
    if (!(cfg.maxTokens > 0)) errors.push(`Tarefa ${task}: maxTokens inválido`);
  }
  checkProvider('embed_documents', config.embedding.provider);
  if (!config.embedding.model?.trim()) errors.push('Tarefa embed_documents: informe o modelo');
  if (!Number.isInteger(config.embedding.dimension) || config.embedding.dimension <= 0 || config.embedding.dimension > 2000) {
    errors.push('Tarefa embed_documents: a dimensão deve ser um inteiro entre 1 e 2000 (limite do índice HNSW)');
  }
  return errors;
}
