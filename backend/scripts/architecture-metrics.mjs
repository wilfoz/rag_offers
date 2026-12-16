// Métricas de Robert C. Martin por módulo e por camada (refactor-dependency-direction): Ca, Ce, I = Ce / (Ca + Ce),
// A e D = |A + I − 1|. A = contratos / (contratos + elementos concretos), como na medição de 16/12/2026: contratos são
// interfaces ou tipos com métodos e classes abstratas; concretos são classes concretas e funções exportadas.
// Ca e Ce contam arquivos (os que importam o componente e os do componente que importam outro). O pacote de planilhas
// entra como componente próprio. Uso: npm run architecture-metrics -w backend [-- --json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { BACKEND_SRC, buildImportGraph, SPREADSHEETS_PACKAGE } from './import-graph.mjs';

const PACKAGE_SRC = path.resolve(BACKEND_SRC, '..', '..', 'packages', 'spreadsheets', 'src');
const PACKAGE_COMPONENT = 'pkg:spreadsheets';

const exported = (n) => n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const hasMethods = (members) => members.some((m) => ts.isMethodSignature(m) ||
  (ts.isPropertySignature(m) && m.type && ts.isFunctionTypeNode(m.type)));

/** Declarações de primeiro nível de um arquivo. */
export function countDeclarations(sourceText, fileName = 'file.ts') {
  const c = { classes: 0, abstractClasses: 0, interfaces: 0, contracts: 0, functions: 0 };
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  sf.forEachChild((n) => {
    if (ts.isClassDeclaration(n)) {
      c.classes++;
      if (n.modifiers?.some((m) => m.kind === ts.SyntaxKind.AbstractKeyword)) c.abstractClasses++;
    } else if (ts.isInterfaceDeclaration(n)) {
      c.interfaces++;
      if (hasMethods(n.members)) c.contracts++;
    } else if (ts.isTypeAliasDeclaration(n)) {
      if ((ts.isTypeLiteralNode(n.type) && hasMethods(n.type.members)) || ts.isFunctionTypeNode(n.type)) c.contracts++;
    } else if (ts.isFunctionDeclaration(n) && exported(n)) {
      c.functions++;
    } else if (ts.isVariableStatement(n) && exported(n)) {
      for (const d of n.declarationList.declarations) {
        if (d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) c.functions++;
      }
    }
  });
  return c;
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.ts$/.test(e.name) && !/\.(spec|test|d)\.ts$/.test(e.name) ? [p] : [];
  });
}

/** Linhas da medição; `granularity` é `module` ou `layer`. */
export function measure(granularity = 'module') {
  const graph = buildImportGraph();
  const componentOf = (file) => {
    if (granularity === 'layer') return file.group;
    return file.module === 'root' ? '(app)' : file.module;
  };
  const comp = new Map(graph.files.map((f) => [f.path, componentOf(f)]));
  const stats = new Map();
  const S = (c) => {
    if (!stats.has(c)) stats.set(c, { files: 0, classes: 0, abstractClasses: 0, interfaces: 0, contracts: 0, functions: 0,
      outFiles: new Set(), inFiles: new Set(), outComps: new Set(), inComps: new Set() });
    return stats.get(c);
  };
  const add = (c, decl) => {
    const s = S(c);
    s.files++;
    for (const k of Object.keys(decl)) s[k] += decl[k];
  };
  for (const f of graph.files) add(comp.get(f.path), countDeclarations(fs.readFileSync(path.join(BACKEND_SRC, f.path), 'utf8'), f.path));
  if (fs.existsSync(PACKAGE_SRC)) for (const f of walk(PACKAGE_SRC)) add(PACKAGE_COMPONENT, countDeclarations(fs.readFileSync(f, 'utf8'), f));

  for (const e of graph.edges) {
    const target = e.to ? comp.get(e.to) : e.external === SPREADSHEETS_PACKAGE ? PACKAGE_COMPONENT : null;
    const source = comp.get(e.from);
    if (!target || target === source) continue;
    S(source).outFiles.add(e.from); S(source).outComps.add(target);
    S(target).inFiles.add(e.from); S(target).inComps.add(source);
  }

  return [...stats.entries()].map(([name, s]) => {
    const ce = s.outFiles.size, ca = s.inFiles.size;
    const I = ca + ce ? ce / (ca + ce) : 0;
    const contracts = s.contracts + s.abstractClasses;
    const concrete = s.classes - s.abstractClasses + s.functions;
    const A = contracts + concrete ? contracts / (contracts + concrete) : 0;
    return { name, files: s.files, ca, ce, I, A, D: Math.abs(A + I - 1), contracts, concrete, dependsOn: [...s.outComps].sort() };
  }).sort((a, b) => b.D - a.D || a.name.localeCompare(b.name));
}

function table(rows) {
  const f2 = (x) => x.toFixed(2).replace('.', ',');
  const head = ['Componente', 'Arq', 'Ca', 'Ce', 'I', 'A', 'D'];
  const body = rows.map((r) => [r.name, r.files, r.ca, r.ce, f2(r.I), f2(r.A), f2(r.D)].map(String));
  const w = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
  const line = (cells) => cells.map((c, i) => (i === 0 ? c.padEnd(w[i]) : c.padStart(w[i]))).join('  ');
  return [line(head), line(w.map((n) => '-'.repeat(n))), ...body.map(line)].join('\n');
}

const isMain = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = { module: measure('module'), layer: measure('layer') };
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 1));
  } else {
    console.log('Por módulo\n\n' + table(result.module) + '\n\nPor camada\n\n' + table(result.layer));
  }
}
