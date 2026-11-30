import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { freshPath, parseProviders } from '../../../src/modules/knowledge-search/infrastructure/cli/compare-providers.js';
import { parseQuestions, scoreAnswer, summarize, type EvalQuestion } from '../../../src/modules/knowledge-search/domain/provider-comparison.js';

const q: EvalQuestion = { id: 'a', question: 'Prazo?', opportunity: 'X', expectedTerms: ['18 meses'], expectedDocument: 'TR.pdf', expectNotFound: false, validated: true };
const ok = { found: true, answer: 'O prazo é de 18 meses [1].', citations: [{ documentName: 'TR.pdf' }], durationMs: 100, inputTokens: 1000, outputTokens: 50, error: null };

describe('comparação entre provedores', () => {
  it('acerto exige os termos esperados e a citação do documento esperado', () => {
    expect(scoreAnswer(q, ok)).toEqual({ id: 'a', correct: true, cited: true, expectedDocumentCited: true });
    expect(scoreAnswer(q, { ...ok, citations: [{ documentName: 'Outro.pdf' }] }).correct).toBe(false);
    expect(scoreAnswer(q, { ...ok, answer: 'O prazo é de 24 meses.' }).correct).toBe(false);
    expect(scoreAnswer({ ...q, validated: false }, ok).correct).toBeNull();
    expect(scoreAnswer({ ...q, expectNotFound: true }, { ...ok, found: false, citations: [] }).correct).toBe(true);
  });

  it('resumo por provedor: acerto, presença de citação, tokens e tempo', () => {
    const s = summarize('anthropic', 'claude-opus-5-5', [q, { ...q, id: 'b', validated: false }], [ok, { ...ok, found: false, citations: [], durationMs: 300 }]);
    expect(s).toMatchObject({ validated: 1, correct: 1, accuracy: 1, citationRate: 0.5, inputTokens: 2000, outputTokens: 100, avgDurationMs: 200 });
  });

  it('o rascunho do conjunto de perguntas é válido e nenhuma pergunta está validada antes da equipe', () => {
    const { questions, errors } = parseQuestions(JSON.parse(fs.readFileSync('eval/questions.json', 'utf8')));
    expect(errors).toEqual([]);
    expect(questions.length).toBeGreaterThanOrEqual(10);
    expect(questions.every((x) => !x.validated)).toBe(true);
  });

  it('provedores na linha de comando e arquivo de saída sem sobrescrever', () => {
    expect(parseProviders('anthropic:claude-opus-5-5, gemini:modelo-x')).toEqual([{ provider: 'anthropic', model: 'claude-opus-5-5' }, { provider: 'gemini', model: 'modelo-x' }]);
    expect(() => parseProviders('openai:gpt')).toThrow(/Provedor inválido/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-out-'));
    fs.writeFileSync(path.join(dir, 'r.json'), '{}');
    expect(path.basename(freshPath(dir, 'r', '.json'))).toBe('r-2.json');
    fs.rmSync(dir, { recursive: true });
  });
});
