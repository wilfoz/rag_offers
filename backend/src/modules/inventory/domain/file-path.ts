/** Informações extraídas do caminho de um arquivo dentro da pasta da oportunidade. */
import { revOf } from '@rag-ofertas/spreadsheets';

export type FileState = 'new' | 'unchanged' | 'changed' | 'removed';
export type FileAnalysisStatus = 'pending' | 'analyzed' | 'out_of_scope' | 'cloud_only';

export interface ParsedFilePath {
  name: string;
  extension: string;
  /** Primeira pasta abaixo da oportunidade, sem a numeração ("5 - Proposta Entregue" → "Proposta Entregue"). */
  section: string | null;
  /** Data da remessa ou entrega, no formato AAAA-MM-DD, lida da primeira pasta com data. */
  deliveryDate: string | null;
  /** Revisão ("R1"), lida das pastas e, na falta, do nome do arquivo. */
  revision: string | null;
}

/** Remove a numeração inicial: "5 - Proposta Entregue", "1- Documentos", "5.4 - 03.06.2026 R1", "2.1 Planilha". */
export function stripNumbering(folder: string): string {
  return folder.replace(/^\s*\d+(?:\.\d+)*\s*(?:-\s*)?/, '').replace(/\s+/g, ' ').trim() || folder.trim();
}

const DATE_RE = /(?:^|[^\d])(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})(?!\d)/;
const REVISION_RE = /(?:^|[\s_\-(.])R(\d{1,2})(?=$|[\s_\-).])/i;

export function dateFromFolder(folder: string): string | null {
  const m = DATE_RE.exec(folder);
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3];
  if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCDate() !== d) return null; // 31/04 e afins
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function revisionFromFolder(folder: string): string | null {
  const m = REVISION_RE.exec(folder);
  return m ? `R${+m[1]}` : null;
}

/** @param filePath caminho relativo à pasta da oportunidade, com "/" como separador */
export function parseFilePath(filePath: string): ParsedFilePath {
  const segments = filePath.split('/').filter(Boolean);
  const name = segments[segments.length - 1] ?? filePath;
  const folders = segments.slice(0, -1);
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  let deliveryDate: string | null = null;
  let revision: string | null = null;
  // A data e a revisão vêm das pastas abaixo da seção (a pasta da remessa ou da entrega).
  for (const f of folders.slice(1)) {
    deliveryDate ??= dateFromFolder(f);
    revision ??= revisionFromFolder(f);
    if (deliveryDate && revision) break;
  }
  if (!revision && extension) {
    const r = revOf(name);
    if (r >= 0) revision = `R${r}`;
  }
  return { name, extension, section: folders.length ? stripNumbering(folders[0]) : null, deliveryDate, revision };
}

/** Arquivos nativos do Google Drive: o conteúdo existe só na nuvem e o arquivo local é um atalho. */
export const CLOUD_EXTENSIONS = new Set(['gdoc', 'gsheet', 'gslides', 'gform', 'gdraw', 'gmap', 'gsite', 'gjam', 'gtable', 'gscript']);
/** Arquivos inventariados mas fora da análise de conteúdo. */
export const OUT_OF_SCOPE_EXTENSIONS = new Set(['dwg']);

/** Situação inicial de um arquivo pela extensão. */
export function initialAnalysisStatus(extension: string): Exclude<FileAnalysisStatus, 'analyzed'> {
  if (OUT_OF_SCOPE_EXTENSIONS.has(extension)) return 'out_of_scope';
  if (CLOUD_EXTENSIONS.has(extension)) return 'cloud_only';
  return 'pending';
}

/** Arquivos de sistema e temporários, que não fazem parte das propostas e não são inventariados. */
export function isIgnoredFile(name: string): boolean {
  return /^(desktop\.ini|thumbs\.db|\.ds_store)$/i.test(name) || name.startsWith('~$');
}
