import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { strFromU8, unzipSync } from 'fflate';
import { Database } from '../../../shared/database/database.js';
import { axisCoordinates } from '../../documents/domain/route.js';
import type { RouteGeometryReader } from '../application/ports.js';

const isZip = (b: Uint8Array) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b;

/** KML de um KMZ (doc.kml ou o primeiro .kml) ou o próprio texto do KML. */
function kmlText(bytes: Uint8Array): string | null {
  if (!isZip(bytes)) return strFromU8(bytes);
  const files = unzipSync(bytes, { filter: (f) => /\.kml$/i.test(f.name) });
  const main = files['doc.kml'] ? 'doc.kml' : Object.keys(files)[0];
  return main ? strFromU8(files[main]) : null;
}

/** Relê o traçado do arquivo original, só para leitura, e devolve as coordenadas do eixo. */
@Injectable()
export class FsRouteGeometryReader implements RouteGeometryReader {
  constructor(private readonly db: Database) {}

  async axis(documentId: string) {
    const r = (await this.db.query<Record<string, unknown>>(
      `SELECT d.member_path, f.path, o.folder, rf.path AS root_path
       FROM document d JOIN file f ON f.id = d.file_id JOIN opportunity o ON o.id = d.opportunity_id JOIN root_folder rf ON rf.id = o.root_folder_id
       WHERE d.id = $1`, [documentId],
    )).rows[0];
    if (!r) return null;
    const root = path.resolve(String(r.root_path));
    const file = path.resolve(root, String(r.folder), ...String(r.path).split('/'));
    if (!file.startsWith(root + path.sep)) return null;
    const buf = await fs.readFile(file, { flag: 'r' });
    let bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
    const member = String(r.member_path ?? '');
    if (member) {
      // Traçado dentro de um ZIP (um nível): só o arquivo do traçado é descompactado.
      const inner = unzipSync(bytes, { filter: (f) => f.name === member });
      if (!inner[member]) return null;
      bytes = inner[member];
    }
    const xml = kmlText(bytes);
    return xml ? axisCoordinates(xml) : null;
  }
}
