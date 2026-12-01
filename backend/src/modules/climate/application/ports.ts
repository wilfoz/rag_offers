import type { LonLat } from '../domain/geo.js';
import type { DailySeries, MonthlyClimate } from '../domain/monthly-climate.js';
import type { PrecipClass } from '../domain/precip-comparison.js';
import type { RouteCandidate } from '../domain/route-suggestion.js';
import type { ScheduleActivity } from '../domain/schedule-overlap.js';

export interface OpportunityRef { id: string; folder: string; category: string }

/** Traçado candidato, com o que a tela mostra do arquivo. */
export interface ClimateRouteCandidate extends RouteCandidate {
  fileId: string; memberPath: string; section: string | null; revision: string | null; deliveryDate: string | null;
  municipalities: string[];
}

/** Arquivo da planilha de custo vigente usada na comparação e no comentário. */
export interface WorkbookRef { extractionId: string; fileId: string | null; fileName: string; path: string | null; revision: string | null; extractedAt: string | null }

export interface ScheduleSource {
  workbook: WorkbookRef | null;
  startDate: { value: string; source: string } | null;
  activities: (ScheduleActivity & { source: { startMonth?: string; endMonth?: string } })[];
  precip: PrecipClass[];
}

/** Municípios para localizar a linha sem traçado, com a origem. */
export interface MunicipalitySource {
  names: string[];
  origin: { kind: 'route'; documentId: string; fileId: string; path: string } | { kind: 'project_field'; documentId: string | null; fileId: string | null; path: string | null; locator: string | null; quote: string | null } | null;
}

export interface ClimateSourceReader {
  opportunity(id: string): Promise<OpportunityRef | null>;
  routeCandidates(opportunityId: string, scope: string): Promise<ClimateRouteCandidate[]>;
  municipalities(opportunityId: string, scope: string): Promise<MunicipalitySource>;
  schedule(opportunityId: string, scope: string): Promise<ScheduleSource>;
}

/** Coordenadas do eixo lidas do arquivo original (somente leitura). */
export interface RouteGeometryReader {
  axis(documentId: string): Promise<{ name: string; coordinates: LonLat[] } | null>;
}

export interface ClimateProviderInfo { name: string; label: string; historyUrl: string }

/** Fonte de clima configurável (Open-Meteo no plano gratuito, a princípio). */
export interface ClimateProvider {
  readonly info: ClimateProviderInfo;
  daily(point: LonLat, start: string, end: string): Promise<{ grid: { latitude: number; longitude: number; elevation: number | null }; daily: DailySeries }>;
  geocode(name: string, state: string | null): Promise<{ latitude: number; longitude: number; label: string } | null>;
}

export interface ClimateHistoryRecord {
  id: string; provider: string; latitude: number; longitude: number; gridLatitude: number | null; gridLongitude: number | null; elevation: number | null;
  startDate: string; endDate: string; monthly: MonthlyClimate[]; fetchedAt: string;
}

export interface ClimatePointRecord {
  id: string; origin: 'route' | 'municipalities'; documentId: string | null; label: string; latitude: number; longitude: number;
  axisName: string | null; axisLengthKm: number | null; municipalities: string[] | null;
  historyId: string | null; distanceKm: number | null; attemptedAt: string | null; error: string | null;
}

export interface NewClimatePoint {
  opportunityId: string; scope: string; origin: 'route' | 'municipalities'; documentId: string | null; label: string; latitude: number; longitude: number;
  axisName: string | null; axisLengthKm: number | null; municipalities: string[] | null;
}

export interface ClimateRepository {
  selection(opportunityId: string, scope: string): Promise<{ documentIds: string[]; confirmedAt: string } | null>;
  saveSelection(opportunityId: string, scope: string, documentIds: string[]): Promise<void>;
  points(opportunityId: string, scope: string): Promise<ClimatePointRecord[]>;
  /** Grava o ponto (por origem e traçado); mantém o histórico anterior quando o novo não veio. */
  upsertPoint(p: NewClimatePoint, result: { historyId: string; distanceKm: number | null } | { error: string }): Promise<void>;
  /** Remove os pontos do escopo que não estão na lista (traçado desmarcado ou troca de origem). */
  keepPoints(opportunityId: string, scope: string, keep: { origin: string; documentId: string | null }[]): Promise<void>;
  history(id: string): Promise<ClimateHistoryRecord | null>;
  findHistory(provider: string, point: LonLat, start: string, end: string): Promise<ClimateHistoryRecord | null>;
  saveHistory(h: Omit<ClimateHistoryRecord, 'id' | 'fetchedAt'>): Promise<ClimateHistoryRecord>;
  /** Reserva uma chamada do dia; false quando o limite já foi atingido. */
  reserveCall(limit: number): Promise<boolean>;
  callsToday(): Promise<number>;
}

export interface ClimateSettings { years: number; dailyLimit: number }

export const CLIMATE_SOURCE_READER = Symbol('CLIMATE_SOURCE_READER');
export const ROUTE_GEOMETRY_READER = Symbol('ROUTE_GEOMETRY_READER');
export const CLIMATE_PROVIDER = Symbol('CLIMATE_PROVIDER');
export const CLIMATE_REPOSITORY = Symbol('CLIMATE_REPOSITORY');
export const CLIMATE_SETTINGS = Symbol('CLIMATE_SETTINGS');
