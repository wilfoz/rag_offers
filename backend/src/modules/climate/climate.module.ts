import { Module } from '@nestjs/common';
import { UnavailableError } from '../../shared/errors/application-errors.js';
import { ClimateHistory } from './application/climate-history.use-case.js';
import { CLIMATE_PROVIDER, CLIMATE_REPOSITORY, CLIMATE_SETTINGS, CLIMATE_SOURCE_READER, ROUTE_GEOMETRY_READER, type ClimateProvider, type ClimateSettings } from './application/ports.js';
import { FsRouteGeometryReader } from './infrastructure/fs-route-geometry.reader.js';
import { OpenMeteoProvider } from './infrastructure/open-meteo.provider.js';
import { PgClimateRepository } from './infrastructure/pg-climate.repository.js';
import { PgClimateSourceReader } from './infrastructure/pg-climate-source.reader.js';
import { ClimateController } from './presentation/climate.controller.js';

const int = (v: string | undefined, fallback: number) => (v && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

/** Fonte de clima pelo ambiente; só o Open-Meteo está implementado. Outro nome deixa a consulta indisponível, com o motivo. */
export function createClimateProvider(env: NodeJS.ProcessEnv = process.env): ClimateProvider {
  const name = (env.CLIMATE_PROVIDER || 'open-meteo').trim();
  if (name !== 'open-meteo') {
    const fail = () => Promise.reject(new UnavailableError(`CLIMATE_PROVIDER "${name}" não suportado (use open-meteo)`));
    return { info: { name, label: name, historyUrl: '' }, daily: fail, geocode: fail };
  }
  return new OpenMeteoProvider({
    archiveUrl: env.CLIMATE_ARCHIVE_URL || 'https://archive-api.open-meteo.com/v1/archive',
    geocodingUrl: env.CLIMATE_GEOCODING_URL || 'https://geocoding-api.open-meteo.com/v1/search',
    timeoutMs: int(env.CLIMATE_TIMEOUT_S, 60) * 1000,
  });
}

export function readClimateSettings(env: NodeJS.ProcessEnv = process.env): ClimateSettings {
  return { years: int(env.CLIMATE_YEARS, 5), dailyLimit: int(env.CLIMATE_DAILY_LIMIT, 10000) };
}

@Module({
  controllers: [ClimateController],
  providers: [
    { provide: CLIMATE_SOURCE_READER, useClass: PgClimateSourceReader },
    { provide: ROUTE_GEOMETRY_READER, useClass: FsRouteGeometryReader },
    { provide: CLIMATE_REPOSITORY, useClass: PgClimateRepository },
    { provide: CLIMATE_PROVIDER, useFactory: () => createClimateProvider() },
    { provide: CLIMATE_SETTINGS, useFactory: () => readClimateSettings() },
    ClimateHistory,
  ],
  exports: [ClimateHistory],
})
export class ClimateModule {}
