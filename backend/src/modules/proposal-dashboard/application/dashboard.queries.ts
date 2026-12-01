import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { buildDashboard } from '../domain/dashboard.js';
import { DASHBOARD_SOURCE_READER, type DashboardSourceReader } from './ports.js';

/** Dashboard-resumo da proposta: visões do projeto e de cada linha, a partir da planilha vigente extraída. */
@Injectable()
export class DashboardQueries {
  constructor(@Inject(DASHBOARD_SOURCE_READER) private readonly sources: DashboardSourceReader) {}

  async get(opportunityId: string, requested: string) {
    const o = await this.sources.opportunity(opportunityId);
    if (!o) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const scopes = await this.sources.scopes(opportunityId);
    const scope = scopes.includes(requested) ? requested : requested === '' ? scopes[0] : null;
    if (scope === null) throw new InvalidInputError(`Escopo "${requested}" fora da oportunidade (${scopes.map((s) => s || 'geral').join(', ')})`);
    const workbook = await this.sources.workbook(opportunityId, scope);
    if (!workbook) return { scope, scopes, workbook: null, pending: 'sem planilha de custo vigente extraída', reidi: null, fileModifiedAt: null, lines: [], views: [] };
    const data = await this.sources.data(workbook);
    return {
      scope, scopes, workbook, pending: null, reidi: data.reidi, fileModifiedAt: data.fileModifiedAt,
      lines: data.lines.map((l) => ({ number: l.number, name: l.name })), ...buildDashboard(data),
    };
  }
}
