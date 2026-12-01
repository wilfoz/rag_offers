import { UnavailableError } from '../../../shared/errors/application-errors.js';
import type { LonLat } from '../domain/geo.js';
import type { DailySeries } from '../domain/monthly-climate.js';
import type { ClimateProvider, ClimateProviderInfo } from '../application/ports.js';

export interface OpenMeteoSettings { archiveUrl: string; geocodingUrl: string; timeoutMs: number }

const numbers = (v: unknown): (number | null)[] => (Array.isArray(v) ? v.map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)) : []);

/**
 * Open-Meteo: API de histórico (reanálise) e de geocodificação. Plano gratuito, a princípio (uso não comercial e
 * 10.000 chamadas por dia, conforme os termos do serviço); as URLs são configuráveis para troca de plano.
 */
export class OpenMeteoProvider implements ClimateProvider {
  readonly info: ClimateProviderInfo;

  constructor(private readonly settings: OpenMeteoSettings, private readonly fetchFn: typeof fetch = fetch) {
    this.info = { name: 'open-meteo', label: 'Open-Meteo · API de histórico', historyUrl: settings.archiveUrl };
  }

  private async get(url: URL): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      res = await this.fetchFn(url, { signal: AbortSignal.timeout(this.settings.timeoutMs), headers: { accept: 'application/json' } });
    } catch (e) {
      throw new UnavailableError(`sem resposta de ${url.host} (${e instanceof Error ? e.message : String(e)})`);
    }
    const body = await res.json().catch(() => null) as Record<string, unknown> | null;
    if (!res.ok || !body) throw new UnavailableError(`${url.host} respondeu ${res.status}${body?.reason ? `: ${String(body.reason)}` : ''}`);
    return body;
  }

  async daily(point: LonLat, start: string, end: string) {
    const url = new URL(this.settings.archiveUrl);
    url.search = new URLSearchParams({
      latitude: String(point[1]), longitude: String(point[0]), start_date: start, end_date: end,
      daily: 'precipitation_sum,wind_gusts_10m_max', wind_speed_unit: 'ms', precipitation_unit: 'mm', timezone: 'America/Sao_Paulo',
    }).toString();
    const body = await this.get(url);
    const d = (body.daily ?? {}) as Record<string, unknown>;
    const time = Array.isArray(d.time) ? d.time.map(String) : [];
    if (!time.length) throw new UnavailableError('resposta sem dados diários');
    const daily: DailySeries = { time, precipitationMm: numbers(d.precipitation_sum), gustMs: numbers(d.wind_gusts_10m_max) };
    return {
      grid: { latitude: Number(body.latitude), longitude: Number(body.longitude), elevation: typeof body.elevation === 'number' ? body.elevation : null },
      daily,
    };
  }

  async geocode(name: string, state: string | null) {
    const url = new URL(this.settings.geocodingUrl);
    url.search = new URLSearchParams({ name, count: '10', language: 'pt', countryCode: 'BR', format: 'json' }).toString();
    const body = await this.get(url);
    const results = (Array.isArray(body.results) ? body.results : []) as Record<string, unknown>[];
    const fold = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const match = results.find((r) => fold(r.name) === fold(name) && (!state || fold(r.admin1) === fold(state)));
    if (!match) return null;
    return { latitude: Number(match.latitude), longitude: Number(match.longitude), label: `${String(match.name)}${match.admin1 ? `/${String(match.admin1)}` : ''}` };
  }
}
