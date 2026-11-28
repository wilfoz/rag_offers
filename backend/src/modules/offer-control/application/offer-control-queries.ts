import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../shared/errors/application-errors.js';
import { OpportunityQueries } from '../../inventory/application/opportunity-queries.js';
import { chronological, currentRevision, matchRecords, type MatchableOpportunity } from '../domain/matching.js';
import { classifyOfferResult } from '../domain/offer-result.js';
import { OFFER_CONTROL_REPOSITORY, type OfferControlRepository } from './ports.js';

@Injectable()
export class OfferControlQueries {
  constructor(
    @Inject(OFFER_CONTROL_REPOSITORY) private readonly repository: OfferControlRepository,
    private readonly opportunities: OpportunityQueries,
  ) {}

  imports() {
    return this.repository.imports();
  }

  async record(id: string) {
    const r = /^\d+$/.test(id) ? await this.repository.record(id) : null;
    if (!r) throw new NotFoundError(`Registro ${id} não encontrado`);
    return r;
  }

  /** A ligação é calculada a partir do inventário atual: uma pasta nova passa a ligar sem reimportar o controle. */
  private async match() {
    const [records, opportunities] = await Promise.all([this.repository.presentRecords(), this.opportunities.list()]);
    const auctions = opportunities.filter((o) => o.category === 'auction_study').map((o) => o.id);
    const scopes = await this.opportunities.auctionScopes(auctions);
    const matchable: MatchableOpportunity[] = opportunities.map((o) => ({ id: o.id, folder: o.folder, category: o.category, code: o.code, scopes: scopes.get(o.id) ?? [] }));
    return { records, matchable, ...matchRecords(records, matchable) };
  }

  /** Histórico de revisões, revisão vigente e resultado de uma oportunidade (por lote, nos estudos de leilão). */
  async forOpportunity(opportunityId: string) {
    const o = await this.opportunities.get(opportunityId);
    const { records, matchable, matches, ambiguous, lotsWithoutRecord } = await this.match();
    const own = records.filter((r) => matches.get(r.id)?.opportunityId === o.id);
    const lots = o.category === 'auction_study' ? matchable.find((m) => m.id === o.id)!.scopes : [''];
    const scopes = [...new Set([...lots, ...own.map((r) => matches.get(r.id)!.scope)])];
    return {
      opportunity: { id: o.id, folder: o.folder, code: o.code, category: o.category },
      lastImport: await this.repository.lastImport(),
      scopes: scopes.map((scope) => {
        const revisions = own.filter((r) => matches.get(r.id)!.scope === scope).sort(chronological);
        const { current, warning } = currentRevision(revisions);
        const amb = ambiguous.find((a) => a.opportunityId === o.id && a.scope === scope);
        const noLot = lotsWithoutRecord.some((l) => l.opportunityId === o.id && l.scope === scope);
        return {
          scope,
          codes: [...new Set(revisions.map((r) => `${r.year}-${r.codeText}`))],
          revisions, current, result: current ? classifyOfferResult(current.status) : null, warning,
          ambiguous: amb ? { codes: amb.codes } : null,
          noRecord: noLot || (!revisions.length && !amb),
        };
      }),
    };
  }

  /** Registros que não ligam a nenhuma oportunidade, com filtro opcional por ano. */
  async unmatched(year?: number) {
    const { records, matches, ambiguous } = await this.match();
    const list = records.filter((r) => !matches.has(r.id) && (year == null || r.year === year)).sort((a, b) => b.year - a.year || chronological(a, b));
    return { total: list.length, ambiguous, records: list };
  }
}
