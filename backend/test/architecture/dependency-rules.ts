// Regras de dependência do backend (refactor-dependency-direction, design "Teste de arquitetura"). Cada regra recebe o
// grafo de imports e devolve as violações com arquivo, import e regra. Uma exceção nova precisa de justificativa num
// comentário e de registro numa mudança OpenSpec.
import type { GraphFile, ImportEdge, ImportGraph } from '../../scripts/import-graph.mjs';

export interface Violation { rule: string; from: string; specifier: string; to: string | null }

export const formatViolation = (v: Violation) =>
  `[${v.rule}] ${v.from} importa "${v.specifier}"${v.to ? ` (${v.to})` : ''}`;

/** Exceções aceitas: origem → destino. */
interface Exception { from: string; to: string; reason: string }
export const EXCEPTIONS: Exception[] = [];

type Rule = (graph: ImportGraph) => Violation[];

function index(graph: ImportGraph) {
  const files = new Map<string, GraphFile>(graph.files.map((f) => [f.path, f]));
  return { files, fileOf: (p: string) => files.get(p)! };
}

const excepted = (e: ImportEdge) => EXCEPTIONS.some((x) => x.from === e.from && x.to === e.to);

const violation = (rule: string, e: ImportEdge): Violation => ({ rule, from: e.from, specifier: e.specifier, to: e.to });

/** Regra 1: domínio sem NestJS, `pg`, sistema de arquivos e outras camadas. */
export const RULE_1 = 'regra 1: domínio só importa domínio';
const DOMAIN_FORBIDDEN_PACKAGES = /^(@nestjs\/.+|pg|node:fs|node:fs\/promises|fs|fs\/promises)$/;
export const domainIsPure: Rule = (graph) => {
  const { fileOf } = index(graph);
  return graph.edges
    .filter((e) => fileOf(e.from).layer === 'domain' && !excepted(e))
    .filter((e) => (e.external ? DOMAIN_FORBIDDEN_PACKAGES.test(e.external) : e.to !== null && fileOf(e.to).layer !== 'domain'))
    .map((e) => violation(RULE_1, e));
};

/**
 * Regra 2: aplicação sem infraestrutura (inclusive `shared/infrastructure`), apresentação, composição,
 * `shared/database`, `cli` nem raiz da aplicação.
 */
export const RULE_2 = 'regra 2: aplicação só importa domínio e aplicação';
const APPLICATION_FORBIDDEN_LAYERS = new Set(['infrastructure', 'presentation', 'composition', 'database', 'cli', 'root']);
export const applicationIsIsolated: Rule = (graph) => {
  const { fileOf } = index(graph);
  return graph.edges
    .filter((e) => fileOf(e.from).layer === 'application' && e.to !== null && APPLICATION_FORBIDDEN_LAYERS.has(fileOf(e.to).layer))
    .filter((e) => !excepted(e))
    .map((e) => violation(RULE_2, e));
};

/** Regra 3: a infraestrutura de um módulo não importa a de outro módulo. */
export const RULE_3 = 'regra 3: infraestrutura não importa a de outro módulo';
export const infrastructureStaysInModule: Rule = (graph) => {
  const { fileOf } = index(graph);
  return graph.edges
    .filter((e) => e.to !== null && e.from.startsWith('modules/') && e.to.startsWith('modules/'))
    .filter((e) => {
      const from = fileOf(e.from), to = fileOf(e.to!);
      return from.layer === 'infrastructure' && to.layer === 'infrastructure' && from.module !== to.module;
    })
    .filter((e) => !excepted(e))
    .map((e) => violation(RULE_3, e));
};

/** Regra 4: nada em `modules/` ou `shared/` importa `cli/` ou a raiz da aplicação. */
export const RULE_4 = 'regra 4: módulos e shared não importam cli nem a raiz';
export const noEntryPointImports: Rule = (graph) => {
  const { fileOf } = index(graph);
  return graph.edges
    .filter((e) => e.to !== null && /^(modules|shared)\//.test(e.from) && ['cli', 'root'].includes(fileOf(e.to).layer))
    .filter((e) => !excepted(e))
    .map((e) => violation(RULE_4, e));
};

/**
 * Regra 5: o grafo entre módulos (só `modules/`, sem `shared`, `config`, `cli` e raiz) não tem ciclos. Cada ciclo é
 * informado por um import de cada dependência entre módulos que o forma.
 */
export const RULE_5 = 'regra 5: grafo de módulos sem ciclos';
export const noModuleCycles: Rule = (graph) => {
  const { fileOf } = index(graph);
  const between = graph.edges.filter((e) => e.to !== null && e.from.startsWith('modules/') && e.to.startsWith('modules/') &&
    fileOf(e.from).module !== fileOf(e.to!).module && !excepted(e));
  const adj = new Map<string, Set<string>>();
  for (const e of between) {
    const a = fileOf(e.from).module;
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a)!.add(fileOf(e.to!).module);
  }
  // Componentes fortemente conexos (Tarjan): um componente com mais de um módulo contém um ciclo.
  const order = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], onStack = new Set<string>();
  const component = new Map<string, number>();
  let counter = 0, components = 0;
  const visit = (v: string) => {
    order.set(v, counter); low.set(v, counter); counter++;
    stack.push(v); onStack.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!order.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, order.get(w)!));
    }
    if (low.get(v) === order.get(v)) {
      let w: string;
      do { w = stack.pop()!; onStack.delete(w); component.set(w, components); } while (w !== v);
      components++;
    }
  };
  for (const v of adj.keys()) if (!order.has(v)) visit(v);
  const size = new Map<number, number>();
  for (const c of component.values()) size.set(c, (size.get(c) ?? 0) + 1);
  const seen = new Set<string>();
  return between
    .filter((e) => {
      const a = fileOf(e.from).module, b = fileOf(e.to!).module, c = component.get(a);
      if (c === undefined || c !== component.get(b) || size.get(c)! < 2 || seen.has(`${a}>${b}`)) return false;
      seen.add(`${a}>${b}`);
      return true;
    })
    .map((e) => violation(RULE_5, e));
};

/** Regra 6: LangChain só no `model-gateway`. */
export const RULE_6 = 'regra 6: LangChain só no model-gateway';
export const langChainOnlyInGateway: Rule = (graph) =>
  graph.edges
    .filter((e) => e.external?.startsWith('@langchain/') && !e.from.startsWith('modules/model-gateway/') && !excepted(e))
    .map((e) => violation(RULE_6, e));

export const RULES: Rule[] = [
  domainIsPure, applicationIsIsolated, infrastructureStaysInModule, noEntryPointImports, noModuleCycles, langChainOnlyInGateway,
];

export const checkAll = (graph: ImportGraph) => RULES.flatMap((rule) => rule(graph));
