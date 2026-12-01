/** Pasta de saída dos arquivos gerados: grava arquivos novos sem sobrescrever e lê os gerados. */
export interface OutputStore {
  /** Nomes que já existem na subpasta. */
  existing(folder: string, names: string[]): Promise<string[]>;
  /** Grava todos ou nenhum (criação exclusiva). */
  writeAll(folder: string, files: { name: string; bytes: Uint8Array }[]): Promise<void>;
  read(folder: string, name: string): Promise<Uint8Array>;
}
