import { Inject, Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError, UnavailableError } from '../../../shared/errors/application-errors.js';
import { centroid, distanceToPolylineKm, parseMunicipality, pointAlong, type LonLat } from '../domain/geo.js';
import { aggregateMonthly, criticalMonths, lastFullYears } from '../domain/monthly-climate.js';
import { compareWithPrecip } from '../domain/precip-comparison.js';
import { isSuggestedRoute } from '../domain/route-suggestion.js';
import { overlapComment, phaseWindows } from '../domain/schedule-overlap.js';
import {
  CLIMATE_PROVIDER, CLIMATE_REPOSITORY, CLIMATE_SETTINGS, CLIMATE_SOURCE_READER, ROUTE_GEOMETRY_READER,
  type ClimateProvider, type ClimateRepository, type ClimateSettings, type ClimateSourceReader, type NewClimatePoint, type RouteGeometryReader,
} from './ports.js';

const MAX_MUNICIPALITIES = 10;
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** Histórico de chuva e vento da linha: traçados sugeridos e confirmados, consulta à fonte de clima e leitura dos meses críticos. */
@Injectable()
export class ClimateHistory {
  constructor(
    @Inject(CLIMATE_SOURCE_READER) private readonly sources: ClimateSourceReader,
    @Inject(ROUTE_GEOMETRY_READER) private readonly geometry: RouteGeometryReader,
    @Inject(CLIMATE_PROVIDER) private readonly provider: ClimateProvider,
    @Inject(CLIMATE_REPOSITORY) private readonly repository: ClimateRepository,
    @Inject(CLIMATE_SETTINGS) private readonly settings: ClimateSettings,
  ) {}

  private async opportunity(id: string) {
    const o = await this.sources.opportunity(id);
    if (!o) throw new NotFoundError(`Oportunidade ${id} não encontrada`);
    return o;
  }

  period(now = new Date()) { return lastFullYears(now, this.settings.years); }

  async view(opportunityId: string, scope: string) {
    await this.opportunity(opportunityId);
    const [candidates, selection, points, municipalities, schedule] = await Promise.all([
      this.sources.routeCandidates(opportunityId, scope), this.repository.selection(opportunityId, scope),
      this.repository.points(opportunityId, scope), this.sources.municipalities(opportunityId, scope), this.sources.schedule(opportunityId, scope),
    ]);
    const selected = new Set(selection?.documentIds ?? []);
    const windows = schedule.startDate ? phaseWindows(schedule.startDate.value, schedule.activities) : [];
    const views = [];
    for (const p of points) {
      const h = p.historyId ? await this.repository.history(p.historyId) : null;
      const critical = h ? criticalMonths(h.monthly) : null;
      views.push({
        ...p, history: h,
        critical,
        comparison: h ? compareWithPrecip(h.monthly, schedule.precip) : [],
        comment: h && critical ? (schedule.startDate ? overlapComment(critical, windows) : null) : null,
      });
    }
    const located = candidates.length > 0 || municipalities.names.length > 0;
    const pending = !located ? 'sem traçado KMZ nem municípios identificados nos documentos'
      : !views.some((v) => v.history) ? (candidates.length && !selection ? 'traçados sugeridos aguardando confirmação' : 'histórico ainda não consultado')
        : null;
    return {
      provider: this.provider.info, period: this.period(), years: this.settings.years,
      candidates: candidates.map((c) => ({ ...c, suggested: isSuggestedRoute(c), selected: selected.has(c.documentId) })),
      selection: selection ? { documentIds: selection.documentIds, confirmedAt: selection.confirmedAt } : null,
      municipalities, workbook: schedule.workbook, startDate: schedule.startDate, windows,
      commentUnavailable: schedule.startDate ? null : schedule.workbook ? 'sem a data de início do cronograma na Info&Cond' : 'sem planilha de custo vigente extraída',
      points: views, pending, callsToday: await this.repository.callsToday(), dailyLimit: this.settings.dailyLimit,
    };
  }

  /** Confirma os traçados usados no clima (subconjunto dos candidatos). */
  async setRoutes(opportunityId: string, scope: string, documentIds: unknown) {
    await this.opportunity(opportunityId);
    if (!Array.isArray(documentIds)) throw new InvalidInputError('Informe a lista de traçados');
    const ids = [...new Set(documentIds.map(String))];
    const candidates = new Set((await this.sources.routeCandidates(opportunityId, scope)).map((c) => c.documentId));
    const unknown = ids.filter((id) => !candidates.has(id));
    if (unknown.length) throw new InvalidInputError(`Traçado fora da oportunidade: ${unknown.join(', ')}`);
    await this.repository.saveSelection(opportunityId, scope, ids);
    const points = await this.repository.points(opportunityId, scope);
    await this.repository.keepPoints(opportunityId, scope, points.filter((p) => p.origin === 'route' && p.documentId && ids.includes(p.documentId)).map((p) => ({ origin: 'route', documentId: p.documentId })));
    return this.view(opportunityId, scope);
  }

  /** Consulta o histórico dos pontos (traçados confirmados ou, sem traçado, municípios); reaproveita o que já foi gravado. */
  async refresh(opportunityId: string, scope: string) {
    await this.opportunity(opportunityId);
    const candidates = await this.sources.routeCandidates(opportunityId, scope);
    const selection = await this.repository.selection(opportunityId, scope);
    const { start, end } = this.period();
    const keep: { origin: string; documentId: string | null }[] = [];

    if (candidates.length) {
      if (!selection) throw new InvalidInputError('Confirme os traçados antes de consultar o histórico');
      if (!selection.documentIds.length) throw new InvalidInputError('Nenhum traçado escolhido');
      for (const id of selection.documentIds) {
        const c = candidates.find((x) => x.documentId === id);
        if (!c) continue;
        keep.push({ origin: 'route', documentId: id });
        const axis = await this.geometry.axis(id).catch(() => null);
        const base = { opportunityId, scope, origin: 'route' as const, documentId: id, label: c.name, axisName: axis?.name ?? c.axisName, axisLengthKm: c.axisLengthKm, municipalities: null };
        if (!axis) {
          await this.repository.upsertPoint({ ...base, latitude: 0, longitude: 0 }, { error: 'eixo não lido do arquivo do traçado' });
          continue;
        }
        const point = pointAlong(axis.coordinates);
        await this.consult({ ...base, longitude: round4(point[0]), latitude: round4(point[1]) }, start, end, axis.coordinates);
      }
    } else {
      const m = await this.sources.municipalities(opportunityId, scope);
      if (!m.names.length) throw new InvalidInputError('Sem traçado KMZ nem municípios identificados: a localização da linha está pendente');
      keep.push({ origin: 'municipalities', documentId: null });
      const found: LonLat[] = [];
      const located: string[] = [];
      for (const name of m.names.slice(0, MAX_MUNICIPALITIES)) {
        const parsed = parseMunicipality(name);
        if (!parsed) continue;
        if (!(await this.repository.reserveCall(this.settings.dailyLimit))) break;
        const g = await this.provider.geocode(parsed.name, parsed.state).catch(() => null);
        if (g) { found.push([g.longitude, g.latitude]); located.push(g.label); }
      }
      const base = { opportunityId, scope, origin: 'municipalities' as const, documentId: null, label: `Centro de ${located.length} município(s)`, axisName: null, axisLengthKm: null, municipalities: located };
      if (!found.length) {
        await this.repository.upsertPoint({ ...base, latitude: 0, longitude: 0, municipalities: m.names }, { error: 'municípios não localizados pela geocodificação' });
      } else {
        const c = centroid(found);
        await this.consult({ ...base, longitude: round4(c[0]), latitude: round4(c[1]) }, start, end, null);
      }
    }
    await this.repository.keepPoints(opportunityId, scope, keep);
    return this.view(opportunityId, scope);
  }

  private async consult(p: NewClimatePoint, start: string, end: string, axis: LonLat[] | null) {
    const distance = (h: { gridLatitude: number | null; gridLongitude: number | null; latitude: number; longitude: number }) =>
      axis ? Math.round(distanceToPolylineKm([h.gridLongitude ?? h.longitude, h.gridLatitude ?? h.latitude], axis) * 10) / 10 : null;
    const stored = await this.repository.findHistory(this.provider.info.name, [p.longitude, p.latitude], start, end);
    if (stored) {
      await this.repository.upsertPoint(p, { historyId: stored.id, distanceKm: distance(stored) });
      return;
    }
    if (!(await this.repository.reserveCall(this.settings.dailyLimit))) {
      await this.repository.upsertPoint(p, { error: `limite diário de ${this.settings.dailyLimit} chamadas à API de clima atingido` });
      return;
    }
    try {
      const r = await this.provider.daily([p.longitude, p.latitude], start, end);
      const h = await this.repository.saveHistory({
        provider: this.provider.info.name, latitude: p.latitude, longitude: p.longitude, gridLatitude: r.grid.latitude, gridLongitude: r.grid.longitude,
        elevation: r.grid.elevation, startDate: start, endDate: end, monthly: aggregateMonthly(r.daily),
      });
      await this.repository.upsertPoint(p, { historyId: h.id, distanceKm: distance(h) });
    } catch (e) {
      const message = e instanceof UnavailableError || e instanceof Error ? e.message : String(e);
      await this.repository.upsertPoint(p, { error: `API de clima indisponível: ${message}` });
    }
  }
}
