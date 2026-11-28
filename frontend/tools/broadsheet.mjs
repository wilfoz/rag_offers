// Copia a folha do sistema de design Broadsheet do protótipo para o frontend, ou confere a cópia.
// A única mudança é tirar o @import das fontes do Google: a Source Serif 4 vem do pacote
// @fontsource/source-serif-4, servida localmente (ver angular.json).
// Uso: node tools/broadsheet.mjs --copy | --check
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const dsRoot = path.resolve(here, '..', '..', 'Prototipagem', '_ds');
const target = path.resolve(here, '..', 'src', 'styles', 'broadsheet.css');
const IMPORT_RE = /^@import url\('https:\/\/fonts\.googleapis\.com[^\n]*\n/m;
const HEADER = (origin) =>
  `/* Cópia de Prototipagem/_ds/${origin}/styles.css gerada por tools/broadsheet.mjs; não editar.\n` +
  `   Sem o @import das fontes do Google: a fonte é servida localmente. */\n`;

const folder = fs.readdirSync(dsRoot).find((d) => fs.existsSync(path.join(dsRoot, d, 'styles.css')));
if (!folder) throw new Error(`styles.css não encontrado em ${dsRoot}`);
const source = fs.readFileSync(path.join(dsRoot, folder, 'styles.css'), 'utf8');
if (!IMPORT_RE.test(source)) throw new Error('O @import das fontes mudou na folha de origem; revisar tools/broadsheet.mjs');
const expected = HEADER(folder) + source.replace(IMPORT_RE, '');

if (process.argv.includes('--copy')) {
  fs.writeFileSync(target, expected);
  console.log(`copiado: ${path.relative(process.cwd(), target)}`);
} else {
  const actual = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (actual !== expected) {
    console.error('src/styles/broadsheet.css difere da folha do protótipo; rode node tools/broadsheet.mjs --copy');
    process.exit(1);
  }
  console.log('broadsheet.css confere com o protótipo');
}
