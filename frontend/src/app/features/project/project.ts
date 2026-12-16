// Página do projeto: funções puras de apresentação (escopo, clima, situação e documentos-fonte).
import type {
  ClimatePointView, ClimateView, MonthlyClimate, OfferControlRecord, OfferResult, OpportunityFile, ProjectField, ProjectSectionId, ScopeColumn, WorkbookRef,
} from '../../core/api/api.types';
import type { ApiSource, CalculatedSource, Source, WorkbookSource } from '../../core/source-panel/source';

export const SECTION_LABEL: Record<ProjectSectionId, string> = {
  general: 'Informações gerais', engineering: 'Engenharia', scope: 'Escopo dos serviços', commercial: 'Condições comerciais e contratuais',
};

export const SCOPE_COLUMN_LABEL: Record<ScopeColumn, string> = { contractor: 'Contratada', client_supply: 'Fornecimento do cliente', excluded: 'Excluído' };

export const RESULT_LABEL: Record<OfferResult, string> = { won: 'Ganha', lost: 'Perdida', closed: 'Encerrada', in_progress: 'Em andamento' };

export const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const nf4 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const br = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

/** "plural": "1 campo" / "3 campos". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** As três colunas do escopo dos serviços, com os itens de cada uma. */
export function scopeColumns(fields: ProjectField[]): { id: ScopeColumn; title: string; items: ProjectField[] }[] {
  return (Object.keys(SCOPE_COLUMN_LABEL) as ScopeColumn[]).map((id) => ({
    id, title: SCOPE_COLUMN_LABEL[id], items: fields.filter((f) => f.section === 'scope' && f.column === id),
  }));
}

export interface Bar { month: number; label: string; value: number | null; text: string; height: number; critical: boolean }

/** Barras de um gráfico mensal: altura em % do maior valor, meses críticos destacados. */
export function bars(monthly: MonthlyClimate[], key: 'rainMm' | 'gustMs', critical: number[]): Bar[] {
  const max = Math.max(0, ...monthly.map((m) => m[key] ?? 0));
  return monthly.map((m) => {
    const v = m[key];
    return { month: m.month, label: MONTH_SHORT[m.month - 1], value: v, text: v === null ? '—' : nf1.format(v), height: v === null || !max ? 0 : Math.max(2, Math.round((v / max) * 100)), critical: critical.includes(m.month) };
  });
}

/** "nov, dez e jan" na ordem do ano. */
export function monthNames(months: number[]): string {
  const n = [...months].sort((a, b) => a - b).map((m) => MONTH_SHORT[m - 1]);
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}

/** Origem do histórico: fonte, ponto consultado (e o da grade), distância ao eixo e período. */
export function climateSource(view: ClimateView, p: ClimatePointView): ApiSource {
  const h = p.history!;
  const years = `${h.startDate.slice(0, 4)}–${h.endDate.slice(0, 4)}`;
  const where = p.origin === 'route'
    ? `no meio do eixo de ${p.label}${p.distanceKm !== null ? ` · ponto da grade a ${nf1.format(p.distanceKm)} km do eixo` : ''}`
    : `centro dos municípios ${p.municipalities?.join(', ') ?? ''} · sem traçado, sem distância ao eixo`;
  return {
    kind: 'api', title: 'Histórico climático', value: `Chuva e rajada mensais, ${years}`, provider: view.provider.label,
    point: `${nf4.format(p.latitude)}; ${nf4.format(p.longitude)} (grade ${nf4.format(h.gridLatitude ?? h.latitude)}; ${nf4.format(h.gridLongitude ?? h.longitude)}) ${where}`,
    period: `${br(h.startDate)} a ${br(h.endDate)} · média mensal de ${view.years} anos · consulta de ${br(h.fetchedAt)}`,
    extractedAt: h.fetchedAt,
  };
}

/** Célula da planilha vigente ("Precip!D7"). */
export function workbookCell(wb: WorkbookRef, title: string, value: string, ref: string): WorkbookSource {
  const i = ref.lastIndexOf('!');
  return {
    kind: 'workbook', title, value, file: { ...(wb.fileId ? { id: wb.fileId } : {}), path: wb.path ?? wb.fileName },
    sheet: i > 0 ? ref.slice(0, i) : ref, cell: i > 0 ? ref.slice(i + 1) : '', revision: wb.revision ? `${wb.revision} · vigente` : 'vigente', extractedAt: wb.extractedAt,
  };
}

const PHASE_LABEL = { civil: 'obras civis', erection: 'montagem de torres', stringing: 'lançamento de cabos' } as const;

/** Origem do comentário: os meses críticos (API) e, do cronograma, a data de início e cada fase com as células. */
export function commentSource(view: ClimateView, p: ClimatePointView): Source {
  const terms: CalculatedSource['terms'] = [];
  const c = p.critical!;
  const api = climateSource(view, p);
  terms.push({ name: 'Meses críticos de chuva (150 mm ou mais)', value: monthNames(c.rain) || 'nenhum', source: api });
  terms.push({ name: 'Meses de maior rajada', value: monthNames(c.gust), source: api });
  if (view.workbook && view.startDate) terms.push({ name: 'Início do cronograma', value: br(view.startDate.value), source: workbookCell(view.workbook, 'Início do cronograma', br(view.startDate.value), view.startDate.source) });
  for (const w of view.windows) {
    if (!view.workbook) break;
    const value = `meses ${w.firstMonth} a ${w.lastMonth}`;
    if (w.startRef) terms.push({ name: `${PHASE_LABEL[w.phase]} · início`, value: `mês ${w.firstMonth}`, source: workbookCell(view.workbook, `Início de ${PHASE_LABEL[w.phase]}`, `mês ${w.firstMonth}`, w.startRef) });
    if (w.endRef) terms.push({ name: `${PHASE_LABEL[w.phase]} · fim`, value: `mês ${w.lastMonth}`, source: workbookCell(view.workbook, `Fim de ${PHASE_LABEL[w.phase]}`, `mês ${w.lastMonth}`, w.endRef) });
    if (!w.startRef && !w.endRef) terms.push({ name: PHASE_LABEL[w.phase], value, source: workbookCell(view.workbook, PHASE_LABEL[w.phase], value, w.sheets[0]) });
  }
  return { kind: 'calculated', title: 'Meses críticos e cronograma', value: p.comment?.text ?? '', formula: 'meses críticos de chuva × obras civis; meses de maior rajada × montagem e lançamento', terms };
}

/** Linha do Controle de Ofertas: arquivo, aba e linha. */
export function offerSource(r: OfferControlRecord, importedAt: string | null, title = 'Controle de Ofertas'): WorkbookSource {
  const i = r.source.lastIndexOf(' · ');
  const file = i > 0 ? r.source.slice(0, i) : r.source;
  const ref = i > 0 ? r.source.slice(i + 3) : '';
  const j = ref.lastIndexOf('!');
  return {
    kind: 'workbook', title, value: r.status ?? '', file: { path: file }, sheet: j > 0 ? ref.slice(0, j) : ref, cell: j > 0 ? ref.slice(j + 1) : '',
    revision: importedAt ? `importado em ${br(importedAt)}` : 'Controle de Ofertas', extractedAt: importedAt,
  };
}

export type FileTag = 'tag-neutral' | 'tag-accent' | 'tag-accent-2' | 'tag-outline';

/** Situação de um arquivo para a tabela de documentos-fonte. */
export function fileStatus(f: Pick<OpportunityFile, 'state' | 'analysisStatus' | 'attached'>): { label: string; tag: FileTag } {
  if (f.analysisStatus === 'out_of_scope') return { label: 'Fora da análise', tag: 'tag-outline' };
  if (f.analysisStatus === 'cloud_only') return { label: 'Apenas na nuvem', tag: 'tag-outline' };
  // Não anexado à proposta: não é analisado, então não está "a analisar" (add-proposal-documents).
  if (f.attached === false && f.analysisStatus === 'pending') return { label: f.state === 'changed' ? 'Alterado · sem análise' : 'Sem análise', tag: 'tag-outline' };
  if (f.state === 'changed') return f.analysisStatus === 'analyzed' ? { label: 'Alterado · reanalisado', tag: 'tag-accent' } : { label: 'Alterado · a analisar', tag: 'tag-accent-2' };
  if (f.analysisStatus === 'pending') return { label: f.state === 'new' ? 'Novo · a analisar' : 'A analisar', tag: 'tag-accent-2' };
  return { label: 'Analisado', tag: 'tag-neutral' };
}

/** Arquivos do escopo: nos estudos de leilão, os da pasta do lote; sem escopo, todos. */
export function filesInScope(files: OpportunityFile[], scope: string): OpportunityFile[] {
  if (!scope) return files;
  return files.filter((f) => f.path.split('/').includes(scope));
}

/** Remessas distintas dos documentos do cliente. */
export function deliveryCount(files: OpportunityFile[]): number {
  return new Set(files.filter((f) => f.deliveryDate).map((f) => f.deliveryDate)).size;
}
