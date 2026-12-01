// Geometria do eixo da linha: ponto no meio pela extensão, distância de um ponto ao eixo e centro de pontos.
import { haversineKm } from '../../documents/domain/route.js';

/** [longitude, latitude] */
export type LonLat = [number, number];

/** Ponto do eixo à fração `f` (0 a 1) da extensão, interpolado no segmento. */
export function pointAlong(coords: LonLat[], f = 0.5): LonLat {
  if (!coords.length) throw new Error('Eixo sem coordenadas');
  if (coords.length === 1) return coords[0];
  const lengths = coords.slice(1).map((c, i) => haversineKm(coords[i], c));
  const target = lengths.reduce((s, x) => s + x, 0) * Math.min(Math.max(f, 0), 1);
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (acc + lengths[i] >= target) {
      const t = lengths[i] ? (target - acc) / lengths[i] : 0;
      const [a, b] = [coords[i], coords[i + 1]];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    acc += lengths[i];
  }
  return coords[coords.length - 1];
}

/** Menor distância (km) do ponto ao eixo, por projeção local em cada segmento. */
export function distanceToPolylineKm(p: LonLat, coords: LonLat[]): number {
  if (!coords.length) return NaN;
  if (coords.length === 1) return haversineKm(p, coords[0]);
  const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180), ky = 110.574;
  const xy = (c: LonLat) => [(c[0] - p[0]) * kx, (c[1] - p[1]) * ky];
  let best = Infinity;
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = xy(coords[i - 1]), [bx, by] = xy(coords[i]);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

export function centroid(points: LonLat[]): LonLat {
  if (!points.length) throw new Error('Sem pontos');
  return [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
}

const UF: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás',
  MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco',
  PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina',
  SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

/** "Fundão/ES", "Viana - ES", "Medeiros Neto (BA)" → nome e estado por extenso; sem UF, estado nulo. */
export function parseMunicipality(text: string): { name: string; state: string | null } | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const m = /^(.+?)\s*(?:\/|-|–|,|\()\s*([A-Za-z]{2})\)?$/.exec(t);
  if (m && UF[m[2].toUpperCase()]) return { name: m[1].trim(), state: UF[m[2].toUpperCase()] };
  return { name: t, state: null };
}
