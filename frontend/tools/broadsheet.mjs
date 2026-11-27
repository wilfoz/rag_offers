// Copia a folha do sistema de design Broadsheet do protótipo para o frontend, ou confere a cópia.
// A única mudança é tirar o @import das fontes do Google: a Source Serif 4 vem do pacote
// @fontsource/source-serif-4, servida localmente (ver angular.json).
// Uso: node tools/broadsheet.mjs --copiar | --conferir
import fs from 'node:fs';
import path from 'node:path';

const aqui = import.meta.dirname;
const dsRaiz = path.resolve(aqui, '..', '..', 'Prototipagem', '_ds');
const destino = path.resolve(aqui, '..', 'src', 'styles', 'broadsheet.css');
const IMPORT_RE = /^@import url\('https:\/\/fonts\.googleapis\.com[^\n]*\n/m;
const CABECALHO = (origem) =>
  `/* Cópia de Prototipagem/_ds/${origem}/styles.css gerada por tools/broadsheet.mjs; não editar.\n` +
  `   Sem o @import das fontes do Google: a fonte é servida localmente. */\n`;

const pasta = fs.readdirSync(dsRaiz).find((d) => fs.existsSync(path.join(dsRaiz, d, 'styles.css')));
if (!pasta) throw new Error(`styles.css não encontrado em ${dsRaiz}`);
const fonte = fs.readFileSync(path.join(dsRaiz, pasta, 'styles.css'), 'utf8');
if (!IMPORT_RE.test(fonte)) throw new Error('O @import das fontes mudou na folha de origem; revisar tools/broadsheet.mjs');
const esperado = CABECALHO(pasta) + fonte.replace(IMPORT_RE, '');

if (process.argv.includes('--copiar')) {
  fs.writeFileSync(destino, esperado);
  console.log(`copiado: ${path.relative(process.cwd(), destino)}`);
} else {
  const atual = fs.existsSync(destino) ? fs.readFileSync(destino, 'utf8') : '';
  if (atual !== esperado) {
    console.error('src/styles/broadsheet.css difere da folha do protótipo; rode node tools/broadsheet.mjs --copiar');
    process.exit(1);
  }
  console.log('broadsheet.css confere com o protótipo');
}
