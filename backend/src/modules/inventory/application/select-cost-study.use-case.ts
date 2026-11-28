import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError } from '../../../shared/errors/application-errors.js';
import { validateSelection, type CostStudySelectionInput } from '../domain/cost-study-selection.js';
import { OpportunityQueries } from './opportunity-queries.js';
import { COST_STUDY_SELECTION_REPOSITORY, FILE_REPOSITORY, type CostStudySelectionRepository, type FileRepository } from './ports.js';

/**
 * Grava a indicação do orçamentista para um escopo, substituindo a anterior: o arquivo vigente, classificado com ou
 * sem REIDI, e opcionalmente a variante com a outra classificação.
 */
@Injectable()
export class SelectCostStudy {
  constructor(
    private readonly queries: OpportunityQueries,
    @Inject(FILE_REPOSITORY) private readonly files: FileRepository,
    @Inject(COST_STUDY_SELECTION_REPOSITORY) private readonly selections: CostStudySelectionRepository,
  ) {}

  async execute(opportunityId: string, input: CostStudySelectionInput) {
    const opportunity = await this.queries.get(opportunityId);
    const normalized = { ...input, scope: input.scope ?? '' };
    const ids = [normalized.current.fileId, ...(normalized.variant ? [normalized.variant.fileId] : [])];
    const reason = validateSelection(normalized, opportunity, await this.files.byIds(ids));
    if (reason) throw new InvalidInputError(reason);
    await this.selections.replace(opportunity.id, normalized);
    return this.queries.costStudy(opportunityId);
  }
}
