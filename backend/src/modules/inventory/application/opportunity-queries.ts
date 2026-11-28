import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { SKIP_DIR_RE, SUPERADO_RE } from '@rag-ofertas/spreadsheets';
import { NotFoundError } from '../../../shared/errors/application-errors.js';
import { opportunityAnalysisStatus } from '../domain/analysis-status.js';
import { costScope, costWorkbookScope } from '../domain/cost-scope.js';
import type { CostScope, CostVersion, Opportunity, OpportunityFile } from '../domain/entities.js';
import { FILE_REPOSITORY, OPPORTUNITY_REPOSITORY, type FileRepository, type OpportunityRecord, type OpportunityRepository } from './ports.js';

/** Consultas das oportunidades, dos arquivos e das versões da planilha de custo. */
@Injectable()
export class OpportunityQueries {
  constructor(
    @Inject(OPPORTUNITY_REPOSITORY) private readonly opportunities: OpportunityRepository,
    @Inject(FILE_REPOSITORY) private readonly files: FileRepository,
  ) {}

  async list(): Promise<Opportunity[]> {
    return this.complete(await this.opportunities.list());
  }

  async get(id: string): Promise<Opportunity> {
    const record = /^\d+$/.test(id) ? await this.opportunities.get(id) : null;
    if (!record) throw new NotFoundError(`Oportunidade ${id} não encontrada`);
    return (await this.complete([record]))[0];
  }

  async listFiles(id: string, includeRemoved = false): Promise<OpportunityFile[]> {
    await this.get(id);
    return this.files.list(id, includeRemoved);
  }

  /**
   * Versões da planilha de custo por escopo: planilhas da seção de estudo de custo com "Calculo LT" no nome ou com o
   * tamanho típico da planilha de custo, ordenadas pela modificação. O sistema lista; quem indica a vigente é o orçamentista.
   */
  async costStudy(id: string): Promise<{ opportunity: Opportunity; scopes: CostScope[] }> {
    const opportunity = await this.get(id);
    const sheets = (await this.files.spreadsheets([id])).sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime());
    const scopes = new Map<string, CostVersion[]>();
    for (const f of sheets) {
      const scope = costWorkbookScope(f, opportunity.category);
      if (scope === null) continue;
      const folders = f.path.split('/').slice(0, -1);
      const version: CostVersion = {
        id: f.id, path: f.path, name: f.name, size: f.size, modifiedAt: f.modifiedAt, revision: f.revision,
        folder: path.posix.dirname(f.path), superseded: folders.some((p) => SUPERADO_RE.test(p)), reference: folders.some((p) => SKIP_DIR_RE.test(p)),
      };
      if (!scopes.has(scope)) scopes.set(scope, []);
      scopes.get(scope)!.push(version);
    }
    return {
      opportunity,
      scopes: [...scopes.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
        .map(([scope, versions]) => ({ scope, versions, selection: opportunity.selections.filter((s) => s.scope === scope) })),
    };
  }

  /** Lotes (escopos da seção de estudo de custo) de cada estudo de leilão. */
  async auctionScopes(opportunityIds: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, Set<string>>();
    for (const f of await this.files.paths(opportunityIds)) {
      const scope = costScope(f.path, 'auction_study');
      if (!scope) continue;
      if (!out.has(f.opportunityId)) out.set(f.opportunityId, new Set());
      out.get(f.opportunityId)!.add(scope);
    }
    return new Map([...out].map(([k, v]) => [k, [...v].sort()]));
  }

  /** Caminho absoluto do arquivo na pasta montada, sem sair dela. */
  async locateFile(fileId: string) {
    const f = /^\d+$/.test(fileId) ? await this.files.locate(fileId) : null;
    if (!f || f.state === 'removed') throw new NotFoundError(`Arquivo ${fileId} não encontrado`);
    const root = path.resolve(f.rootPath);
    const absolutePath = path.resolve(root, f.folder, ...f.path.split('/'));
    if (!absolutePath.startsWith(root + path.sep)) throw new NotFoundError(`Arquivo ${fileId} não encontrado`);
    return { ...f, absolutePath };
  }

  /** Acrescenta a situação da análise e a contagem de versões da planilha de custo. */
  private async complete(records: OpportunityRecord[]): Promise<Opportunity[]> {
    const versions = new Map<string, number>();
    if (records.length) {
      const category = new Map(records.map((o) => [o.id, o.category]));
      for (const f of await this.files.spreadsheets(records.map((o) => o.id))) {
        if (costWorkbookScope(f, category.get(f.opportunityId)!) !== null) versions.set(f.opportunityId, (versions.get(f.opportunityId) ?? 0) + 1);
      }
    }
    return records.map((o) => ({ ...o, analysisStatus: opportunityAnalysisStatus(o), costVersions: versions.get(o.id) ?? 0 }));
  }
}
