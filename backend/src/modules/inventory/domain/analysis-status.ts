export type AnalysisStatus = 'not_analyzed' | 'analyzing' | 'changed' | 'analyzed';

/**
 * Situação da análise de uma oportunidade. `analyzed` conta os arquivos com alguma análise registrada,
 * mesmo que tenham mudado depois. "Em análise" vale enquanto houver arquivo na fila (tarefa pendente ou em execução),
 * e não só durante a execução, porque o trabalhador analisa um arquivo por vez (add-analysis-progress).
 */
export function opportunityAnalysisStatus(c: { analyzed: number; pending: number; queued: number }): AnalysisStatus {
  if (c.queued > 0) return 'analyzing';
  if (c.analyzed === 0) return 'not_analyzed';
  return c.pending > 0 ? 'changed' : 'analyzed';
}
