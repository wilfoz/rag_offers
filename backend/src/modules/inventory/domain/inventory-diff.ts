/** Comparação entre o que foi visto na pasta e o que o inventário já conhece (regra pura, sem leitura de arquivo). */
import type { FileAnalysisStatus, FileState } from './file-path.js';

/** Arquivo visto na varredura. */
export interface ScannedFile {
  /** Relativo à pasta varrida, com "/" como separador. */
  path: string;
  size: number;
  modifiedAt: Date;
}

/** Pasta ou arquivo que não pôde ser lido ("" é a própria pasta varrida). */
export interface ScanError {
  path: string;
  error: string;
}

/** Arquivo conhecido pelo inventário. */
export interface KnownFile {
  id: string;
  path: string;
  size: number;
  modifiedAt: Date;
  hash: string | null;
  state: FileState;
  analysisStatus: FileAnalysisStatus;
}

export interface FileDiff {
  added: ScannedFile[];
  /** Mesmo tamanho e data, já conhecidos e presentes. */
  unchanged: KnownFile[];
  /** Mesmo tamanho e data, mas marcados como removidos antes: voltaram. */
  restored: { known: KnownFile; seen: ScannedFile }[];
  /** Tamanho ou data mudaram: o hash decide se o conteúdo mudou. */
  toVerify: { known: KnownFile; seen: ScannedFile }[];
  removed: KnownFile[];
}

/** Verdadeiro se o caminho está dentro de uma pasta que não pôde ser lida. */
export function isUnderUnreadableFolder(filePath: string, errors: ScanError[]): boolean {
  return errors.some((e) => e.path === '' || filePath === e.path || filePath.startsWith(`${e.path}/`));
}

export function diffFiles(known: KnownFile[], seen: ScannedFile[], errors: ScanError[]): FileDiff {
  const byPath = new Map(known.map((k) => [k.path, k]));
  const diff: FileDiff = { added: [], unchanged: [], restored: [], toVerify: [], removed: [] };
  for (const s of seen) {
    const k = byPath.get(s.path);
    if (!k) { diff.added.push(s); continue; }
    byPath.delete(s.path);
    const same = k.size === s.size && k.modifiedAt.getTime() === s.modifiedAt.getTime();
    if (same) {
      if (k.state === 'removed') diff.restored.push({ known: k, seen: s });
      else diff.unchanged.push(k);
    } else diff.toVerify.push({ known: k, seen: s });
  }
  // Arquivos não vistos: removidos, salvo os que estão sob uma pasta ilegível.
  diff.removed = [...byPath.values()].filter((k) => k.state !== 'removed' && !isUnderUnreadableFolder(k.path, errors));
  return diff;
}

/** Arquivo só na nuvem não tem conteúdo local: o hash não é calculado. */
export const needsHash = (k: KnownFile): boolean => k.analysisStatus !== 'cloud_only';

/** Mesmo hash: o conteúdo não mudou, só a data (ou o tamanho informado). */
export const contentUnchanged = (k: KnownFile, newHash: string | null): boolean => !!newHash && !!k.hash && newHash === k.hash;
