// Grafo de imports do backend (refactor-dependency-direction), lido com o compilador TypeScript. Usado pelo teste de
// arquitetura (test/architecture) e pela medição das métricas de Martin (architecture-metrics.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const SPREADSHEETS_PACKAGE = '@rag-ofertas/spreadsheets';
export const LAYERS = ['domain', 'application', 'infrastructure', 'presentation'];
export const BACKEND_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

/**
 * Imports de um arquivo: estáticos (`import`, inclusive `import type`), reexportações (`export ... from`) e `import()`
 * dinâmico com texto fixo.
 * @returns {{ specifier: string, kind: 'import' | 'export' | 'dynamic', typeOnly: boolean }[]}
 */
export function parseImports(sourceText, fileName = 'file.ts') {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  const out = [];
  const visit = (n) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const clause = n.importClause;
      const typeOnly = !!clause && (clause.isTypeOnly ||
        (!clause.name && !!clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((e) => e.isTypeOnly)));
      out.push({ specifier: n.moduleSpecifier.text, kind: 'import', typeOnly });
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      out.push({ specifier: n.moduleSpecifier.text, kind: 'export', typeOnly: n.isTypeOnly });
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword &&
      n.arguments.length > 0 && ts.isStringLiteralLike(n.arguments[0])) {
      out.push({ specifier: n.arguments[0].text, kind: 'dynamic', typeOnly: false });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/**
 * Módulo, camada e grupo (granularidade "camada" da medição) de um arquivo, pelo caminho relativo a `src`.
 * Camadas: domain, application, infrastructure, presentation, composition (`*.module.ts` na raiz do módulo),
 * database e errors (`shared`), config, cli e root (raiz da aplicação).
 * @returns {{ module: string, layer: string, group: string }}
 */
export function classify(relPath) {
  const parts = relPath.split(/[\\/]+/);
  if (parts.length === 1) return { module: 'root', layer: 'root', group: '(app)' };
  const [top] = parts;
  if (top === 'modules') {
    const module = parts[1];
    if (parts.length === 3) return { module, layer: 'composition', group: `${module}/(composição)` };
    return { module, layer: parts[2], group: `${module}/${parts[2]}` };
  }
  if (top === 'shared') {
    const area = parts[1];
    const group = parts.length > 2 ? `shared/${area}` : 'shared/(raiz)';
    if (LAYERS.includes(area)) return { module: 'shared', layer: area, group };
    // Subpasta com camadas próprias (shared/queue/domain ...) e módulos NestJS (*.module.ts) de shared.
    if (parts.length > 3 && LAYERS.includes(parts[2])) return { module: 'shared', layer: parts[2], group };
    if (parts.at(-1).endsWith('.module.ts')) return { module: 'shared', layer: 'composition', group };
    return { module: 'shared', layer: area, group };
  }
  if (top === 'cli') return { module: 'cli', layer: 'cli', group: 'cli' };
  if (top === 'config') return { module: 'config', layer: 'config', group: 'config' };
  return { module: top, layer: 'presentation', group: top }; // health
}

/** Nome do pacote de um especificador externo (`@escopo/nome/sub` → `@escopo/nome`; `node:fs` fica igual). */
export function packageOf(specifier) {
  if (specifier.startsWith('node:')) return specifier;
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.ts$/.test(e.name) && !/\.(spec|test|d)\.ts$/.test(e.name) ? [p] : [];
  });
}

const posix = (p) => p.split(path.sep).join('/');

/**
 * Grafo de imports de `srcDir` (padrão: backend/src). Cada aresta tem o arquivo de origem, o destino resolvido
 * (caminho relativo a `srcDir`) ou o pacote externo, e o tipo do import.
 * @returns {{ files: { path: string, module: string, layer: string, group: string }[],
 *   edges: { from: string, to: string | null, external: string | null, specifier: string, kind: string, typeOnly: boolean }[] }}
 */
export function buildImportGraph(srcDir = BACKEND_SRC) {
  const root = path.resolve(srcDir);
  const abs = walk(root);
  const known = new Set(abs);
  const files = abs.map((f) => ({ path: posix(path.relative(root, f)), ...classify(path.relative(root, f)) }));
  const edges = [];
  for (const f of abs) {
    const from = posix(path.relative(root, f));
    for (const imp of parseImports(fs.readFileSync(f, 'utf8'), f)) {
      if (!imp.specifier.startsWith('.')) {
        edges.push({ from, to: null, external: packageOf(imp.specifier), ...imp });
        continue;
      }
      const base = path.resolve(path.dirname(f), imp.specifier);
      const noExt = base.replace(/\.(js|mjs|ts)$/, '');
      const target = [noExt + '.ts', path.join(noExt, 'index.ts'), base].find((c) => known.has(c));
      edges.push({ from, to: target ? posix(path.relative(root, target)) : null, external: null, ...imp });
    }
  }
  return { files, edges };
}
