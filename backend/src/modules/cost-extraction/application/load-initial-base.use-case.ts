import type { BaseFile, InitialLoadResult } from '../domain/initial-load.js';
import type { InitialLoadRepository } from './ports.js';

/** Carga inicial do base.json: uma única vez. */
export class LoadInitialBase {
  constructor(private readonly repository: InitialLoadRepository) {}

  async execute(base: BaseFile): Promise<InitialLoadResult> {
    if (!Array.isArray(base.ofertas)) throw new Error('O arquivo não tem o bloco "ofertas" do base.json');
    const at = await this.repository.loadedAt();
    if (at) throw new Error(`A carga inicial do base.json já foi feita em ${at.toISOString().slice(0, 10)}; ela é única.`);
    return this.repository.load(base);
  }
}
