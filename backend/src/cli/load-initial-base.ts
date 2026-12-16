// Carga inicial, feita uma única vez, a partir de BASE/base.json.
// Uso: DATABASE_URL=… node backend/dist/cli/load-initial-base.js <caminho do base.json>
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Database } from '../shared/database/database.js';
import { migrate } from '../shared/database/migrate.js';
import { LoadInitialBase } from '../modules/cost-extraction/application/load-initial-base.use-case.js';
import type { BaseFile } from '../modules/cost-extraction/domain/initial-load.js';
import { PgInitialLoadRepository } from '../modules/cost-extraction/infrastructure/pg-initial-load.repository.js';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  const url = process.env.DATABASE_URL;
  if (!file || !url) {
    console.error('Uso: DATABASE_URL=… npm run load-initial-base -w backend -- <caminho do base.json>');
    process.exit(2);
  }
  const db = new Database({ databaseUrl: url });
  migrate(db.pool, undefined, () => undefined)
    .then(() => new LoadInitialBase(new PgInitialLoadRepository(db)).execute(JSON.parse(fs.readFileSync(file, 'utf8')) as BaseFile))
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((e) => { console.error((e as Error).message); process.exitCode = 1; })
    .finally(() => db.onModuleDestroy());
}
