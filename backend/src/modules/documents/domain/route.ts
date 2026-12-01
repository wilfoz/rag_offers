/** Traçado de um KMZ ou KML: linhas, extensão, marcadores e municípios informados no arquivo. */

export interface RouteLine { name: string; points: number; lengthKm: number }
export interface RouteSummary {
  name: string | null;
  lines: RouteLine[];
  /** Linha tomada como eixo do traçado e a regra que a escolheu. */
  axis: { name: string; lengthKm: number; rule: 'name' | 'longest' } | null;
  placemarks: { name: string; description: string | null }[];
  /** Municípios presentes no arquivo (campos de dados ou pastas de municípios); vazio quando o arquivo não informa. */
  municipalities: string[];
}

const EARTH_KM = 6371.0088;

export function haversineKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lineLengthKm(coords: [number, number][]): number {
  let km = 0;
  for (let i = 1; i < coords.length; i++) km += haversineKm(coords[i - 1], coords[i]);
  return km;
}

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const tag = (xml: string, name: string) => { const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(xml); return m ? decode(m[1]) : null; };

function parseCoordinates(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const t of text.trim().split(/\s+/)) {
    const [lon, lat] = t.split(',').map(Number);
    if (Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) out.push([lon, lat]);
  }
  return out;
}

const AXIS_NAME = /centerline|center line|eixo|tra[cç]ado|diretriz|alinhamento|\blt\b/i;
const MUNICIPALITY_FIELD = /^(nm_mun|nm_municip|municipio|município|municipality|cidade|nome_munic)/i;

export function parseKml(xml: string): RouteSummary {
  const doc = /<Document\b[^>]*>([\s\S]*)<\/Document>/.exec(xml)?.[1] ?? xml;
  const name = tag(doc.replace(/<(Folder|Placemark)\b[\s\S]*/, ''), 'name');
  const lines: RouteLine[] = [];
  const placemarks: RouteSummary['placemarks'] = [];
  const municipalities = new Set<string>();
  for (const m of xml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g)) {
    const body = m[1];
    const pname = tag(body, 'name') ?? '';
    const description = tag(body, 'description');
    for (const ls of body.matchAll(/<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/g)) {
      const coords = parseCoordinates(ls[1]);
      if (coords.length >= 2) lines.push({ name: pname || `Linha ${lines.length + 1}`, points: coords.length, lengthKm: lineLengthKm(coords) });
    }
    if (/<Point\b/.test(body) && pname) placemarks.push({ name: pname, description: description && description.length > 300 ? description.slice(0, 300) + '…' : description });
    for (const sd of body.matchAll(/<(?:SimpleData|Data)\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/(?:SimpleData|Data)>/g)) {
      if (MUNICIPALITY_FIELD.test(sd[1])) { const v = decode(sd[2].replace(/<\/?value>/g, '')); if (v) municipalities.add(v); }
    }
  }
  for (const f of xml.matchAll(/<Folder\b[^>]*>\s*<name>([\s\S]*?)<\/name>([\s\S]*?)<\/Folder>/g)) {
    if (/munic/i.test(decode(f[1]))) for (const n of f[2].matchAll(/<Placemark\b[^>]*>[\s\S]*?<name>([\s\S]*?)<\/name>/g)) { const v = decode(n[1]); if (v) municipalities.add(v); }
  }
  const chosen = pickAxis(lines);
  const axis = chosen ? { name: chosen.line.name, lengthKm: chosen.line.lengthKm, rule: chosen.rule } : null;
  return { name, lines, axis, placemarks: placemarks.slice(0, 500), municipalities: [...municipalities].sort() };
}

/** Eixo do traçado: a linha mais longa com nome de eixo (centerline, LT, traçado…) ou, sem ela, a mais longa. */
function pickAxis<T extends RouteLine>(lines: T[]): { line: T; rule: 'name' | 'longest' } | null {
  const named = lines.filter((l) => AXIS_NAME.test(l.name)).sort((a, b) => b.lengthKm - a.lengthKm)[0];
  if (named) return { line: named, rule: 'name' };
  const longest = [...lines].sort((a, b) => b.lengthKm - a.lengthKm)[0];
  return longest ? { line: longest, rule: 'longest' } : null;
}

/** Coordenadas ([longitude, latitude]) do eixo do traçado, pela mesma regra do resumo; null sem linhas. */
export function axisCoordinates(xml: string): { name: string; coordinates: [number, number][] } | null {
  const lines: (RouteLine & { coordinates: [number, number][] })[] = [];
  for (const m of xml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g)) {
    const pname = tag(m[1], 'name') ?? '';
    for (const ls of m[1].matchAll(/<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/g)) {
      const coordinates = parseCoordinates(ls[1]);
      if (coordinates.length >= 2) lines.push({ name: pname || `Linha ${lines.length + 1}`, points: coordinates.length, lengthKm: lineLengthKm(coordinates), coordinates });
    }
  }
  const chosen = pickAxis(lines);
  return chosen ? { name: chosen.line.name, coordinates: chosen.line.coordinates } : null;
}

/** Texto do traçado para a busca: nome, eixo, extensão, linhas, municípios e marcadores. */
export function routeText(r: RouteSummary, fileName: string): string {
  const km = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const parts = [`Traçado ${r.name ?? fileName} (arquivo ${fileName}).`];
  if (r.axis) parts.push(`Eixo: ${r.axis.name}, extensão ${km(r.axis.lengthKm)} km (calculada pelas coordenadas do arquivo).`);
  if (r.lines.length > 1) parts.push(`Linhas no arquivo: ${r.lines.slice(0, 30).map((l) => `${l.name} (${km(l.lengthKm)} km)`).join('; ')}.`);
  if (r.municipalities.length) parts.push(`Municípios: ${r.municipalities.join(', ')}.`);
  if (r.placemarks.length) parts.push(`Marcadores: ${r.placemarks.slice(0, 80).map((p) => p.name).join(', ')}.`);
  return parts.join('\n');
}
