import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import type { CostStudySelectionSummary } from '../domain/entities.js';
import { OpportunityQueries } from './opportunity-queries.js';
import {
  COST_TEMPLATE_REPOSITORY, COST_TEMPLATE_SOURCE,
  type CostTemplateChoice, type CostTemplateFile, type CostTemplateRepository, type CostTemplateSource,
} from './ports.js';

/** Planilha da proposta de um escopo (oportunidade ou lote): vigente, versões na pasta e modelo escolhido. */
export interface ProposalWorkbookScope {
  scope: string;
  current: CostStudySelectionSummary | null;
  /** Versões da planilha de custo encontradas na pasta para o escopo. */
  versions: number;
  template: (CostTemplateChoice & { found: boolean }) | null;
}

/**
 * Planilha da proposta (add-proposal-documents, passo 1): a vigente indicada pelo orçamentista ou, sem planilha de custo,
 * uma planilha-modelo da pasta de templates. O modelo só fica registrado: não é lido nem extraído.
 */
@Injectable()
export class CostTemplates {
  constructor(
    private readonly opportunities: OpportunityQueries,
    @Inject(COST_TEMPLATE_SOURCE) private readonly source: CostTemplateSource,
    @Inject(COST_TEMPLATE_REPOSITORY) private readonly choices: CostTemplateRepository,
  ) {}

  async available(): Promise<{ folder: string; templates: CostTemplateFile[] }> {
    return { folder: this.source.folder, templates: await this.source.list() };
  }

  async proposalWorkbook(opportunityId: string): Promise<{ folder: string; templates: CostTemplateFile[]; scopes: ProposalWorkbookScope[] }> {
    const { opportunity, scopes: costScopes } = await this.opportunities.costStudy(opportunityId);
    const [templates, choices, lots] = await Promise.all([
      this.source.list(), this.choices.list(opportunity.id), this.opportunities.auctionScopes([opportunity.id]),
    ]);
    const names = new Set(templates.map((t) => t.name));
    const all = new Set<string>([...costScopes.map((s) => s.scope), ...(lots.get(opportunity.id) ?? [])]);
    if (!all.size) all.add('');
    const scopes = [...all].sort((a, b) => a.localeCompare(b, 'pt-BR')).map((scope): ProposalWorkbookScope => {
      const cost = costScopes.find((s) => s.scope === scope);
      const current = opportunity.selections.find((s) => s.scope === scope && s.role === 'current') ?? null;
      const choice = choices.find((c) => c.scope === scope);
      // Vigente indicada: o modelo deixa de valer (a gravação da vigente já o apaga).
      return {
        scope, current, versions: cost?.versions.length ?? 0,
        template: choice && !current ? { ...choice, found: names.has(choice.fileName) } : null,
      };
    });
    return { folder: this.source.folder, templates, scopes };
  }

  async choose(opportunityId: string, scope: string, fileName: string) {
    const view = await this.proposalWorkbook(opportunityId);
    const target = view.scopes.find((s) => s.scope === (scope ?? ''));
    if (!target) throw new InvalidInputError(`Escopo "${scope}" fora da oportunidade (${view.scopes.map((s) => s.scope || 'geral').join(', ')})`);
    if (target.current) throw new ConflictError('A planilha vigente já foi indicada para este escopo; o modelo não se aplica.');
    if (!view.templates.length) throw new InvalidInputError(`Nenhuma planilha-modelo foi fornecida em ${view.folder}.`);
    if (!view.templates.some((t) => t.name === fileName)) throw new InvalidInputError(`A planilha-modelo "${fileName}" não está em ${view.folder}.`);
    await this.choices.save(opportunityId, target.scope, fileName);
    return this.proposalWorkbook(opportunityId);
  }

  async remove(opportunityId: string, scope: string) {
    await this.opportunities.get(opportunityId);
    if (!(await this.choices.remove(opportunityId, scope ?? ''))) throw new NotFoundError('Nenhuma planilha-modelo escolhida para este escopo.');
    return this.proposalWorkbook(opportunityId);
  }
}
