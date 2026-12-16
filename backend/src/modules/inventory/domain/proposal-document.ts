/** Documentos da proposta (add-proposal-documents): situação da análise de um arquivo anexado. Regra pura, sem banco. */
import type { FileAnalysisStatus, FileState } from './file-path.js';

export type AttachmentStatus =
  | 'analyzed' | 'same_content' | 'queued' | 'analyzing' | 'changed' | 'to_analyze'
  | 'out_of_scope' | 'cloud_only' | 'failed' | 'unreadable' | 'removed';

export type TaskState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/** O que o banco sabe do arquivo, da última tarefa de análise e do documento gravado para ele. */
export interface AttachmentFacts {
  state: FileState;
  extension: string;
  analysisStatus: FileAnalysisStatus;
  analyzedAt: Date | null;
  /** Última tarefa `analyze_file` do arquivo, de qualquer situação. */
  task: { status: TaskState; error: string | null; finishedAt: Date | null } | null;
  /** Documento do próprio arquivo (fora de ZIP), quando já analisado. */
  document: { textStatus: string; statusDetail: string | null; sameContentPath: string | null } | null;
  /** Erro ao ler o arquivo para conferir o conteúdo no anexo. */
  readError?: string | null;
}

export interface AttachmentSituation {
  status: AttachmentStatus;
  /** Data da análise, quando houver. */
  date: Date | null;
  /** Motivo, erro ou caminho do arquivo de mesmo conteúdo. */
  detail: string | null;
  /** Precisa entrar na fila: a pendente sem tarefa ativa. */
  needsAnalysis: boolean;
}

const CLOUD_DETAIL = 'conteúdo só no Google Drive: exporte para PDF, DOCX ou XLSX, ou deixe o arquivo disponível off-line';

export function attachmentSituation(f: AttachmentFacts): AttachmentSituation {
  const active = f.task?.status === 'pending' || f.task?.status === 'running';
  const needsAnalysis = f.state !== 'removed' && f.analysisStatus === 'pending' && !active;
  const s = (status: AttachmentStatus, detail: string | null = null, date: Date | null = null) => ({ status, detail, date, needsAnalysis });

  if (f.state === 'removed') return s('removed', 'removido da pasta no último inventário');
  if (f.analysisStatus === 'out_of_scope') return s('out_of_scope', `${f.extension.toUpperCase() || 'arquivo'} fora da análise`);
  if (f.analysisStatus === 'cloud_only') return s('cloud_only', CLOUD_DETAIL);
  if (f.task?.status === 'running') return s('analyzing');
  if (f.task?.status === 'pending') return s('queued');
  if (f.readError && f.analysisStatus === 'pending') return s('unreadable', f.readError);

  if (f.analysisStatus === 'analyzed') {
    const d = f.document;
    if (d?.sameContentPath) return s('same_content', d.sameContentPath, f.analyzedAt);
    if (d?.textStatus === 'skipped') return s('out_of_scope', d.statusDetail, f.analyzedAt);
    if (d?.textStatus === 'failed') return s('failed', d.statusDetail, f.analyzedAt);
    return s('analyzed', null, f.analyzedAt);
  }

  // Pendente: a última tarefa falhou depois da última análise (ou sem análise).
  const failedAfter = f.task?.status === 'failed' && (!f.analyzedAt || !f.task.finishedAt || f.task.finishedAt >= f.analyzedAt);
  if (failedAfter) return s('failed', f.task!.error);
  return f.analyzedAt ? s('changed', null, f.analyzedAt) : s('to_analyze');
}
