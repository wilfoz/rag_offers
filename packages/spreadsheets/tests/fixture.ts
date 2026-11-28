// Base de referência (44 ofertas, 77 LTs, 43 histogramas) para os testes de paridade.
// Contém preços e margens: é local e NÃO é versionada (.gitignore). Sem ela, os testes que dependem dela são pulados.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Base } from '../src/types';

export const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'base-referencia.json');

export const fixture: Base | null = fs.existsSync(FIXTURE) ? (JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Base) : null;
export const semFixture = fixture === null;

if (semFixture) {
  console.warn('⚠ tests/fixtures/base-referencia.json ausente: testes de paridade com a base de referência pulados (a fixture é local e não versionada).');
}
