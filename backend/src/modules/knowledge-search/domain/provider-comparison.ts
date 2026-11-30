/** Conjunto de testes da tarefa answer_with_sources e a pontuação por provedor. */
import { fold } from '../../documents/domain/text-normalization.js';

export interface EvalQuestion {
  id: string;
  question: string;
  /** Pasta da oportunidade (identidade da oportunidade). */
  opportunity: string;
  /** Termos que a resposta certa contém (por exemplo "18 meses"); vazio enquanto a equipe não validar. */
  expectedTerms: string[];
  /** Nome do arquivo que deve ser citado; null se qualquer fonte serve. */
  expectedDocument: string | null;
  /** Verdadeiro quando a resposta certa é "informação não encontrada". */
  expectNotFound: boolean;
  /** Validada pela equipe; só as validadas entram no acerto. */
  validated: boolean;
}

export interface EvalAnswer { found: boolean; answer: string; citations: { documentName: string }[]; durationMs: number; inputTokens: number; outputTokens: number; error: string | null }

export interface EvalScore { id: string; correct: boolean | null; cited: boolean; expectedDocumentCited: boolean | null }

export function scoreAnswer(q: EvalQuestion, a: EvalAnswer): EvalScore {
  const cited = a.found && a.citations.length > 0;
  const expectedDocumentCited = q.expectedDocument ? a.citations.some((c) => fold(c.documentName) === fold(q.expectedDocument!)) : null;
  let correct: boolean | null = null;
  if (q.validated && !a.error) {
    if (q.expectNotFound) correct = !a.found;
    else correct = a.found && q.expectedTerms.every((t) => fold(a.answer).includes(fold(t))) && expectedDocumentCited !== false;
  }
  return { id: q.id, correct, cited, expectedDocumentCited };
}

export interface ProviderSummary {
  provider: string; model: string; questions: number; validated: number; correct: number; accuracy: number | null;
  citationRate: number; errors: number; inputTokens: number; outputTokens: number; avgDurationMs: number;
}

export function summarize(provider: string, model: string, questions: EvalQuestion[], answers: EvalAnswer[]): ProviderSummary {
  const scores = questions.map((q, i) => scoreAnswer(q, answers[i]));
  const graded = scores.filter((s) => s.correct !== null);
  const answerable = questions.map((q, i) => ({ q, a: answers[i] })).filter(({ q, a }) => !q.expectNotFound && !a.error);
  return {
    provider, model, questions: questions.length, validated: graded.length, correct: graded.filter((s) => s.correct).length,
    accuracy: graded.length ? graded.filter((s) => s.correct).length / graded.length : null,
    citationRate: answerable.length ? answerable.filter(({ a }) => a.found && a.citations.length > 0).length / answerable.length : 0,
    errors: answers.filter((a) => a.error).length,
    inputTokens: answers.reduce((s, a) => s + a.inputTokens, 0), outputTokens: answers.reduce((s, a) => s + a.outputTokens, 0),
    avgDurationMs: answers.length ? Math.round(answers.reduce((s, a) => s + a.durationMs, 0) / answers.length) : 0,
  };
}

/** Confere o arquivo do conjunto de perguntas. */
export function parseQuestions(raw: unknown): { questions: EvalQuestion[]; errors: string[] } {
  const errors: string[] = [];
  const list = (raw as { questions?: unknown[] })?.questions;
  if (!Array.isArray(list)) return { questions: [], errors: ['O arquivo precisa de uma lista "questions"'] };
  const questions = list.map((x, i) => {
    const q = x as Partial<EvalQuestion>;
    if (!q.id || !q.question || !q.opportunity) errors.push(`Pergunta ${i + 1}: informe id, question e opportunity`);
    return {
      id: String(q.id ?? i + 1), question: String(q.question ?? ''), opportunity: String(q.opportunity ?? ''),
      expectedTerms: Array.isArray(q.expectedTerms) ? q.expectedTerms.map(String) : [], expectedDocument: q.expectedDocument ?? null,
      expectNotFound: !!q.expectNotFound, validated: !!q.validated,
    };
  });
  return { questions, errors };
}
