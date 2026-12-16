/** Documentos da proposta (add-proposal-documents): regras puras da tela de anexo e da preparação da proposta. */
import type { AttachResponse, OpportunityFile, ProposalDocument, ProposalWorkbookScope, ProposalWorkbookView } from '../../core/api/api.types';
import { formatDate, reidiLabel } from '../../shared/formatting/formatting';

/** Pasta da árvore do diálogo: caminho relativo à oportunidade ('' na raiz), subpastas, arquivos diretos e total com as subpastas. */
export interface FolderNode { name: string; path: string; folders: FolderNode[]; files: OpportunityFile[]; count: number }

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
/** Ordem das pastas e arquivos: alfabética, com os números em ordem numérica ("2 - …" antes de "10 - …"). */
const byName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });

/** Arquivo encontrado pela busca: o caminho contém o termo, sem acento nem caixa; sem termo, todos. */
export function matchesSearch(search: string): (f: OpportunityFile) => boolean {
  const q = fold(search.trim());
  return (f) => !q || fold(f.path).includes(q);
}

/**
 * Árvore aninhada de pastas e subpastas a partir do caminho relativo dos arquivos, sem os removidos. Com busca, só
 * ficam os arquivos cujo caminho contém o termo (sem acento nem caixa) e as pastas no caminho deles.
 */
export function folderTree(files: OpportunityFile[], search = ''): FolderNode {
  const found = matchesSearch(search);
  const root: FolderNode = { name: '', path: '', folders: [], files: [], count: 0 };
  const index = new Map<string, FolderNode>([['', root]]);
  const nodeFor = (path: string): FolderNode => {
    const found = index.get(path);
    if (found) return found;
    const parent = nodeFor(folderOf(path));
    const node: FolderNode = { name: path.slice(path.lastIndexOf('/') + 1), path, folders: [], files: [], count: 0 };
    parent.folders.push(node);
    index.set(path, node);
    return node;
  };
  for (const f of files) {
    if (f.state === 'removed') continue;
    if (!found(f)) continue;
    nodeFor(folderOf(f.path)).files.push(f);
  }
  const finish = (n: FolderNode): number => {
    n.folders.sort((a, b) => byName(a.name, b.name));
    n.files.sort((a, b) => byName(a.name, b.name));
    n.count = n.files.length + n.folders.reduce((sum, c) => sum + finish(c), 0);
    return n.count;
  };
  finish(root);
  return root;
}

/** Pode ser escolhido para anexar: presente na pasta e ainda não anexado. */
export const selectable = (f: OpportunityFile) => f.state !== 'removed' && !f.attached;

/** Arquivos escolhíveis da pasta e das subpastas ("pasta inteira"); com busca, só os encontrados nela. */
export function selectableUnder(files: OpportunityFile[], folder: string, search = ''): OpportunityFile[] {
  const found = matchesSearch(search);
  return files.filter((f) => selectable(f) && (folder === '' || f.path.startsWith(`${folder}/`)) && found(f));
}

/** Resumo da resposta do anexo, por situação, para mostrar ao orçamentista. */
export function attachSummary(r: AttachResponse): string[] {
  const fresh = r.results.filter((x) => !x.alreadyAttached);
  const n = (pred: (x: AttachResponse['results'][number]) => boolean) => fresh.filter(pred).length;
  const lines: [number, string, string][] = [
    [n((x) => x.status === 'analyzed'), 'já analisado', 'já analisados'],
    [n((x) => x.status === 'same_content'), 'com o mesmo conteúdo de um documento já analisado', 'com o mesmo conteúdo de documentos já analisados'],
    [n((x) => x.status === 'queued'), 'posto na fila de análise', 'postos na fila de análise'],
    [n((x) => x.status === 'changed'), 'mudou desde a análise e voltou para a fila', 'mudaram desde a análise e voltaram para a fila'],
    [n((x) => x.status === 'out_of_scope'), 'fora da análise', 'fora da análise'],
    [n((x) => x.status === 'cloud_only'), 'apenas na nuvem', 'apenas na nuvem'],
    [n((x) => x.status === 'unreadable'), 'não pôde ser lido para conferir o conteúdo', 'não puderam ser lidos para conferir o conteúdo'],
    [n((x) => x.alsoAnalyzedIn.length > 0), 'também analisado em outra oportunidade (analisado de novo nesta)', 'também analisados em outra oportunidade (analisados de novo nesta)'],
    [r.results.length - fresh.length, 'já estava anexado', 'já estavam anexados'],
    [r.refused.length, 'recusado', 'recusados'],
  ];
  const out = lines.filter(([c]) => c > 0).map(([c, one, many]) => `${c} ${c === 1 ? one : many}`);
  if (r.unchecked) out.push(`${r.unchecked} ${r.unchecked === 1 ? 'foi para a fila sem conferir o conteúdo' : 'foram para a fila sem conferir o conteúdo'} (tempo esgotado): a análise detecta as cópias`);
  return out;
}

/** Documentos anexados agrupados pela seção da pasta. */
export function bySection(docs: ProposalDocument[]): { section: string; docs: ProposalDocument[] }[] {
  const m = new Map<string, ProposalDocument[]>();
  for (const d of docs) {
    const s = d.section ?? '(raiz da oportunidade)';
    m.set(s, [...(m.get(s) ?? []), d]);
  }
  return [...m.entries()].map(([section, list]) => ({ section, docs: list }));
}

/** Planilha da proposta do escopo aberto na página. */
export function workbookScope(view: ProposalWorkbookView | null, scope: string): ProposalWorkbookScope | null {
  if (!view) return null;
  return view.scopes.find((s) => s.scope === scope) ?? (view.scopes.length === 1 ? view.scopes[0] : null);
}

/** Texto do passo 1 ("Planilha da proposta"). */
export function workbookStep(s: ProposalWorkbookScope | null, templatesAvailable: number): { kind: 'current' | 'versions' | 'template' | 'choose' | 'none'; text: string; warning: string | null } {
  if (!s) return { kind: 'none', text: 'Planilha da proposta não carregada.', warning: null };
  if (s.current) return { kind: 'current', text: `Vigente: ${s.current.name}${s.current.revision ? ` · ${s.current.revision}` : ''} · ${reidiLabel(s.current.reidi)}`, warning: null };
  if (s.versions) return { kind: 'versions', text: `${s.versions} ${s.versions === 1 ? 'versão' : 'versões'} da planilha de custo na pasta · indique a vigente`, warning: null };
  if (s.template) {
    return {
      kind: 'template', text: `Planilha-modelo: ${s.template.fileName} · escolhida em ${formatDate(s.template.selectedAt)}`,
      warning: s.template.found ? null : 'modelo não encontrado na pasta de templates',
    };
  }
  return templatesAvailable
    ? { kind: 'choose', text: 'Sem planilha de custo na pasta: escolha uma planilha-modelo.', warning: null }
    : { kind: 'none', text: 'Sem planilha de custo na pasta e nenhuma planilha-modelo fornecida.', warning: null };
}
