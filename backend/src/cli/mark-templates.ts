// Gera as cópias dos templates de PT e PC com marcadores nomeados (templates/marcadores/), sem alterar os originais.
// Uso: npm run mark-templates -w backend [-- --dir <pasta dos templates>] [--force]
import fs from 'node:fs';
import path from 'node:path';
import { TEMPLATE_FILES, type TemplateKind } from '../modules/proposal-assembly/domain/template-marks.js';
import { markTemplate } from '../modules/proposal-assembly/infrastructure/mark-templates.js';

const args = process.argv.slice(2);
const dirArg = args.indexOf('--dir');
const dir = path.resolve(dirArg >= 0 ? args[dirArg + 1] : process.env.TEMPLATES_HOST_DIR ?? path.join(process.cwd(), '..', 'templates'));
const force = args.includes('--force');

let failed = false;
for (const kind of Object.keys(TEMPLATE_FILES) as TemplateKind[]) {
  const { original, marked } = TEMPLATE_FILES[kind];
  const src = path.join(dir, original), dst = path.join(dir, marked);
  if (!fs.existsSync(src)) { console.error(`✗ ${kind}: template original não encontrado em ${src}`); failed = true; continue; }
  if (fs.existsSync(dst) && !force) { console.error(`✗ ${kind}: ${dst} já existe (pode ter edições da equipe); use --force para gerar de novo`); failed = true; continue; }
  const { bytes, report } = markTemplate(new Uint8Array(fs.readFileSync(src, { flag: 'r' })), kind);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, bytes);
  console.log(`✓ ${kind}: ${path.relative(dir, dst)} · ${report.applied.filter((a) => a.count).length} regras aplicadas`);
  for (const m of report.missing) { console.log(`  ⚠ não aplicada: ${m}`); }
}
process.exit(failed ? 1 : 0);
