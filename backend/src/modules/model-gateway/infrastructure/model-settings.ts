import fs from 'node:fs';
import { mergeTasksConfig, type ProviderName } from '../domain/model-task.js';
import type { ModelSettings } from '../application/ports.js';

/** Credenciais dos provedores lidas do ambiente. */
export const providerKeys = (env: NodeJS.ProcessEnv = process.env): Partial<Record<ProviderName, string>> => ({
  ...(env.ANTHROPIC_API_KEY ? { anthropic: env.ANTHROPIC_API_KEY } : {}),
  ...(env.GEMINI_API_KEY || env.GOOGLE_API_KEY ? { gemini: (env.GEMINI_API_KEY || env.GOOGLE_API_KEY)! } : {}),
});

/** Configuração das tarefas: padrão do código, sobrescrito por MODEL_TASKS (JSON) ou pelo arquivo MODEL_TASKS_FILE. */
export function readModelSettings(env: NodeJS.ProcessEnv = process.env): ModelSettings {
  let override: unknown = {};
  let source = 'padrão';
  if (env.MODEL_TASKS_FILE) {
    override = JSON.parse(fs.readFileSync(env.MODEL_TASKS_FILE, 'utf8'));
    source = env.MODEL_TASKS_FILE;
  } else if (env.MODEL_TASKS) {
    override = JSON.parse(env.MODEL_TASKS);
    source = 'MODEL_TASKS';
  }
  const keys = providerKeys(env);
  return { config: mergeTasksConfig(override), credentials: { anthropic: !!keys.anthropic, gemini: !!keys.gemini }, source };
}
