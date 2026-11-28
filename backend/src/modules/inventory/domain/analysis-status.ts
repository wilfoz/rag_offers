export type AnalysisStatus = 'not_analyzed' | 'analyzing' | 'changed' | 'analyzed';

/**
 * Situação da análise de uma oportunidade. `analyzed` conta os arquivos com alguma análise registrada,
 * mesmo que tenham mudado depois.
 */
export function opportunityAnalysisStatus(c: { analyzed: number; pending: number; running: number }): AnalysisStatus {
  if (c.running > 0) return 'analyzing';
  if (c.analyzed === 0) return 'not_analyzed';
  return c.pending > 0 ? 'changed' : 'analyzed';
}
