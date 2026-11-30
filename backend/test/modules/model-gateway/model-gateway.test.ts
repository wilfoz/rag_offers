import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ModelGatewayService } from '../../../src/modules/model-gateway/application/model-gateway.service.js';
import { ModelOutputError, type ChatProvider, type ChatRequest, type ModelCallEntry, type ModelCallLog } from '../../../src/modules/model-gateway/application/ports.js';
import { DEFAULT_TASKS, mergeTasksConfig, validateTasksConfig } from '../../../src/modules/model-gateway/domain/model-task.js';
import { verifyAnswer } from '../../../src/modules/model-gateway/domain/sourced-answer.js';
import { readModelSettings } from '../../../src/modules/model-gateway/infrastructure/model-settings.js';

class MemoryLog implements ModelCallLog {
  entries: ModelCallEntry[] = [];
  async record(e: ModelCallEntry) { this.entries.push(e); }
  async list() { return this.entries.map((e, i) => ({ ...e, id: String(i) })); }
}

const usage = { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 };
function provider(name: 'anthropic' | 'gemini', outputs: unknown[], refusal: string | null = null): ChatProvider & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return { name, requests, async complete(r) { requests.push(r); return { output: outputs.shift(), refusal, usage }; } };
}

function gateway(chat: ChatProvider[], override: unknown = {}, credentials = { anthropic: true, gemini: true }) {
  const log = new MemoryLog();
  const g = new ModelGatewayService({ config: mergeTasksConfig(override), credentials, source: 'teste' }, chat, [], log);
  return { g, log };
}

describe('configuração das tarefas', () => {
  it('padrão válido com as duas credenciais', () => {
    expect(validateTasksConfig(DEFAULT_TASKS, { anthropic: true, gemini: true })).toEqual([]);
  });

  it('provedor sem credencial é recusado com o motivo', () => {
    const errors = validateTasksConfig(mergeTasksConfig({ chat: { classify_document: { provider: 'gemini', model: 'gemini-2.5-flash' } } }), { anthropic: true });
    expect(errors).toContain('Tarefa classify_document: o provedor gemini não tem credencial configurada');
  });

  it('provedor não cadastrado é recusado', () => {
    const errors = validateTasksConfig(mergeTasksConfig({ chat: { answer_with_sources: { provider: 'outro' } } }), { anthropic: true, gemini: true });
    expect(errors[0]).toMatch(/provedor "outro" não cadastrado/);
  });

  it('troca de provedor por configuração (MODEL_TASKS), sem alteração de código', () => {
    const s = readModelSettings({ MODEL_TASKS: JSON.stringify({ chat: { classify_document: { provider: 'gemini', model: 'gemini-2.5-flash' } } }), GEMINI_API_KEY: 'x', ANTHROPIC_API_KEY: 'y' });
    expect(s.config.chat.classify_document).toMatchObject({ provider: 'gemini', model: 'gemini-2.5-flash' });
    expect(s.config.chat.answer_with_sources.provider).toBe('anthropic');
    expect(s.credentials).toEqual({ anthropic: true, gemini: true });
    expect(s.source).toBe('MODEL_TASKS');
  });
});

describe('saída estruturada', () => {
  const schema = z.object({ item: z.string(), unitPrice: z.number() });

  it('resposta fora do esquema: repete uma vez e, se persistir, falha sem devolver o item', async () => {
    const p = provider('anthropic', [{ item: 'Isolador' }, { item: 'Isolador' }]);
    const { g, log } = gateway([p]);
    await expect(g.structured('classify_document', { system: 's', prompt: 'p' }, schema)).rejects.toBeInstanceOf(ModelOutputError);
    expect(p.requests).toHaveLength(2);
    expect(p.requests[1].prompt).toContain('não atendeu ao esquema');
    expect(log.entries.map((e) => [e.attempt, e.status])).toEqual([[1, 'invalid_output'], [2, 'invalid_output']]);
  });

  it('segunda tentativa válida é aceita', async () => {
    const p = provider('anthropic', [{ item: 'Isolador' }, { item: 'Isolador', unitPrice: 12.5 }]);
    const { g, log } = gateway([p]);
    await expect(g.structured('classify_document', { system: 's', prompt: 'p' }, schema)).resolves.toEqual({ item: 'Isolador', unitPrice: 12.5 });
    expect(log.entries.map((e) => e.status)).toEqual(['invalid_output', 'succeeded']);
    expect(log.entries[1]).toMatchObject({ provider: 'anthropic', model: 'claude-opus-5-5', inputTokens: 100, outputTokens: 20 });
  });

  it('cada tarefa usa o provedor e o modelo configurados', async () => {
    const a = provider('anthropic', [{ item: 'a', unitPrice: 1 }]);
    const b = provider('gemini', [{ item: 'b', unitPrice: 2 }]);
    const { g } = gateway([a, b], { chat: { classify_document: { provider: 'gemini', model: 'gemini-2.5-flash' } } });
    await g.structured('classify_document', { system: 's', prompt: 'p' }, schema);
    expect(a.requests).toHaveLength(0);
    expect(b.requests[0].model).toBe('gemini-2.5-flash');
  });

  it('recusa do modelo é registrada como recusada', async () => {
    const p = provider('anthropic', [null], 'cyber');
    const { g, log } = gateway([p]);
    await expect(g.structured('classify_document', { system: 's', prompt: 'p' }, schema)).rejects.toThrow(/recusou/);
    expect(log.entries[0]).toMatchObject({ status: 'refused', error: 'cyber' });
  });

  it('tarefa sem credencial não chama o provedor', async () => {
    const p = provider('anthropic', []);
    const { g } = gateway([p], {}, { anthropic: false, gemini: true });
    await expect(g.structured('classify_document', { system: 's', prompt: 'p' }, schema)).rejects.toThrow(/credencial/);
    expect(p.requests).toHaveLength(0);
  });
});

describe('respostas com fonte', () => {
  const passages = [
    { number: 1, text: 'O prazo de execução das obras é de 18 (dezoito) meses, contados da Ordem de Serviço.' },
    { number: 2, text: 'El plazo de garantía será de 24 meses según la cláusula 12.' },
  ];

  it('citação conferida: o texto citado está no trecho (sem diferença de acento e caixa)', () => {
    const r = verifyAnswer({ found: true, answer: 'O prazo é de 18 meses [1].', citations: [{ passage: 1, quote: 'prazo de EXECUCAO das obras é de 18 (dezoito) meses' }] }, passages);
    expect(r).toMatchObject({ found: true, citations: [{ passage: 1 }], rejected: [] });
  });

  it('citação inventada é descartada; sem citação válida, a informação não foi encontrada', () => {
    const r = verifyAnswer({ found: true, answer: 'O preço é R$ 10 milhões [1].', citations: [{ passage: 1, quote: 'preço global de R$ 10 milhões' }, { passage: 7, quote: 'x' }] }, passages);
    expect(r.found).toBe(false);
    expect(r.answer).toBe('');
    expect(r.rejected.map((x) => x.reason)).toEqual(['texto citado não está no trecho', 'trecho inexistente']);
  });

  it('fonte em espanhol: a citação fica no idioma original', () => {
    const r = verifyAnswer({ found: true, answer: 'A garantia é de 24 meses [2].', citations: [{ passage: 2, quote: 'El plazo de garantía será de 24 meses' }] }, passages);
    expect(r.citations[0].quote).toBe('El plazo de garantía será de 24 meses');
  });

  it('o pedido leva os trechos numerados e as regras de citação', async () => {
    const p = provider('anthropic', [{ found: true, answer: 'Prazo de 18 meses [1].', citations: [{ passage: 1, quote: 'O prazo de execução das obras é de 18 (dezoito) meses' }] }]);
    const { g } = gateway([p]);
    const r = await g.answerWithSources('Qual o prazo?', passages.map((x) => ({ ...x, label: 'arquivo TR.pdf · página 3' })));
    expect(r.found).toBe(true);
    expect(p.requests[0].prompt).toContain('[1] arquivo TR.pdf · página 3');
    expect(p.requests[0].system).toMatch(/Nunca estime valores/);
  });
});
