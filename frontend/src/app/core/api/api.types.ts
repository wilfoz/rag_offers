/**
 * Formatos devolvidos pela API (contrato em openspec/changes/refactor-english-clean-architecture/design.md,
 * seção "API (rotas e JSON)"). JSON em camelCase.
 */
import type { Source } from '../source-panel/source';

export type OpportunityCategory = 'proposal' | 'auction_study' | 'non_standard';
export type AnalysisStatus = 'not_analyzed' | 'analyzing' | 'changed' | 'analyzed';
export type FileState = 'new' | 'unchanged' | 'changed' | 'removed';
export type FileAnalysisStatus = 'pending' | 'analyzed' | 'out_of_scope' | 'cloud_only';
export type Reidi = 'with_reidi' | 'without_reidi';
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface Inventory {
  id: string;
  status: 'running' | 'completed' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  opportunities: number;
  files: number;
  added: number;
  changed: number;
  unchanged: number;
  removed: number;
  outOfScope: number;
  cloudOnly: number;
  queued: number;
  errors: { path: string; error: string }[];
  error: string | null;
}

export interface TaskSummary {
  id: string;
  type?: string;
  status: TaskStatus;
  attempts: number;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
}

export interface Task extends TaskSummary {
  payload: unknown;
  key: string | null;
  maxAttempts: number;
  finishedAt: string | null;
  result: unknown;
}

export interface RootFolder {
  id: string;
  path: string;
  name: string;
  readOnly: boolean;
  registeredAt: string;
  /** Pasta removida (dados guardados, fora das listas e do inventário), ou null se ativa. */
  removedAt: string | null;
  opportunities: number;
  lastInventory: Inventory | null;
  lastTask: TaskSummary | null;
}

/** POST /root-folders {path}. */
export interface RegisterRootFolderResult {
  rootFolder: RootFolder;
  task: TaskSummary;
  alreadyRegistered: boolean;
  /** A pasta estava removida e foi reativada. */
  reactivated: boolean;
}

/** POST /root-folders/:id/inventories. */
export interface EnqueueResult {
  task: TaskSummary;
  created: boolean;
}

export interface CostStudySelectionSummary {
  scope: string;
  role: 'current' | 'variant';
  reidi: Reidi | null;
  fileId: string;
  name: string;
  revision: string | null;
}

export interface Opportunity {
  id: string;
  folder: string;
  category: OpportunityCategory;
  code: string | null;
  projectType: string | null;
  client: string | null;
  project: string | null;
  rootFolderId: string;
  rootFolder: string;
  files: number;
  /** Documentos anexados à proposta e, entre eles, os analisáveis (add-proposal-documents). */
  attached: number;
  attachedAnalyzable: number;
  /** Contagens da análise, só dos documentos anexados. */
  analyzed: number;
  pending: number;
  changedPending: number;
  outOfScope: number;
  cloudOnly: number;
  lastAnalysisAt: string | null;
  /** Arquivos em análise agora (tarefa em execução). */
  running: number;
  /** Arquivos na fila de análise: tarefas pendentes ou em execução (add-analysis-progress). */
  queued: number;
  selections: CostStudySelectionSummary[];
  analysisStatus: AnalysisStatus;
  /** Versões da planilha de custo encontradas, somando os escopos. */
  costVersions: number;
}

export interface OpportunityFile {
  id: string;
  path: string;
  name: string;
  extension: string;
  size: number;
  modifiedAt: string;
  section: string | null;
  deliveryDate: string | null;
  revision: string | null;
  state: FileState;
  analysisStatus: FileAnalysisStatus;
  analyzedAt: string | null;
  removedAt: string | null;
  /** Anexado à proposta e situação da análise (lista do diálogo "Anexar documentos"). */
  attached?: boolean;
  attachment?: AttachmentSituation;
}

/* ---------- Documentos da proposta e planilha-modelo (add-proposal-documents) ---------- */

export type AttachmentStatus =
  | 'analyzed' | 'same_content' | 'queued' | 'analyzing' | 'changed' | 'to_analyze'
  | 'out_of_scope' | 'cloud_only' | 'failed' | 'unreadable' | 'removed';

export interface AttachmentSituation { status: AttachmentStatus; date: string | null; detail: string | null }

export interface ProposalDocument extends AttachmentSituation {
  fileId: string;
  path: string;
  name: string;
  section: string | null;
  revision: string | null;
  deliveryDate: string | null;
  attachedAt: string | null;
  origin: 'user' | 'migration' | null;
  /** Outras oportunidades em que o mesmo conteúdo já foi analisado. */
  alsoAnalyzedIn: { opportunityId: string; folder: string }[];
}

export interface ProposalDocumentsSummary {
  attached: number; analyzed: number; queued: number; pending: number; failed: number; outOfScope: number; removed: number;
}

export interface ProposalDocumentsView { documents: ProposalDocument[]; summary: ProposalDocumentsSummary }

export interface AttachResult extends ProposalDocument { queued: boolean; alreadyAttached: boolean }

export interface AttachResponse {
  results: AttachResult[];
  refused: { fileId: string; path: string; reason: string }[];
  queued: number;
  /** Arquivos que foram para a fila sem a conferência do conteúdo (tempo esgotado). */
  unchecked: number;
}

export interface CostTemplateFile { name: string; size: number; modifiedAt: string }

export interface ProposalWorkbookScope {
  scope: string;
  current: CostStudySelectionSummary | null;
  versions: number;
  template: { scope: string; fileName: string; selectedAt: string; found: boolean } | null;
}

export interface ProposalWorkbookView { folder: string; templates: CostTemplateFile[]; scopes: ProposalWorkbookScope[] }

export interface CostVersion {
  id: string;
  path: string;
  name: string;
  size: number;
  modifiedAt: string;
  revision: string | null;
  folder: string;
  superseded: boolean;
  reference: boolean;
}

export interface CostScope {
  /** '' nas oportunidades comuns; nos estudos de leilão, a subpasta do lote. */
  scope: string;
  versions: CostVersion[];
  selection: CostStudySelectionSummary[];
}

export interface CostStudy {
  opportunity: Opportunity;
  scopes: CostScope[];
}

/** PUT /opportunities/:id/cost-study/selection → CostStudy. */
export interface CostStudySelectionInput {
  scope: string;
  current: { fileId: string; reidi: Reidi | null };
  variant?: { fileId: string; reidi: Reidi } | null;
}

/* ---------- Extração da planilha de custo ---------- */

export type ExtractionStatus = 'running' | 'completed' | 'failed' | 'superseded';

export interface ExtractionSummary {
  lines: { number: number; voltageKv: number | null; name: string; lengthKm: number | null; lengthSource: string | null; source: string | null }[];
  totalLengthKm: number | null;
  voltagesKv: number[];
  linesSource: string | null;
  sheets: { expected: number; read: number; missing: string[]; byAlias: { official: string; actual: string }[]; series: number[] };
  formulaErrors: { total: number; bySheet: Record<string, number>; byType: Record<string, number> };
  identification: { status: 'matches' | 'mismatch' | 'not_compared'; details: string[] };
  length: { mismatches: { sheet: string; cell: string | null; detail: string }[] };
  positionMismatches: { sheet: string; expected: string | null; found: string | null; detail: string }[];
  missingLabels: number;
  warnings: string[];
  risks: number;
  recalculation: { mode: string | null; confirmable: false; message: string };
}

export interface ExtractionRecord {
  id: string;
  status: ExtractionStatus;
  fileId: string;
  fileName: string;
  filePath: string | null;
  fileSize: number;
  fileModifiedAt: string;
  mapVersion: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  error: string | null;
  calcMode: string | null;
  sheetCount: number | null;
  summary: ExtractionSummary | null;
  /** A extração corresponde à versão atual do arquivo vigente. */
  isCurrent: boolean;
}

export interface ExtractionFinding {
  kind: string;
  sheet: string | null;
  cell: string | null;
  detail: string;
  expected: string | null;
  found: string | null;
}

/** GET /opportunities/:id/extraction?scope=. */
export interface ExtractionReview {
  scope: string;
  selection: CostStudySelectionSummary | null;
  extraction: ExtractionRecord | null;
  task: { id: string; status: TaskStatus; attempts: number; error: string | null } | null;
  findings: ExtractionFinding[];
  initialLoad: { id: string; status: ExtractionStatus; fileName: string; baseCalcError: boolean | null; supersededAt: string | null }[];
  history: {
    id: string;
    status: ExtractionStatus;
    fileName: string;
    fileModifiedAt: string | null;
    mapVersion: string | null;
    startedAt: string;
    finishedAt: string | null;
    error: string | null;
  }[];
}

/** POST /opportunities/:id/extraction {scope?, force?}. */
export interface RequestExtractionResult {
  task: { id: string; status: TaskStatus };
  created: boolean;
}

/* ---------- Controle de Ofertas ---------- */

export type OfferResult = 'won' | 'lost' | 'closed' | 'in_progress';

export interface OfferControlRecord {
  id: string;
  key: string;
  year: number;
  codeText: string | null;
  codeNumber: number | null;
  codeSuffix: string | null;
  area: string | null;
  client: string | null;
  project: string | null;
  deliveryDate: string | null;
  deliveryDateText: string | null;
  presentationYear: number | null;
  estimatedValue: number | null;
  valueText: string | null;
  notes: string | null;
  status: string | null;
  currentFlag: number | null;
  rowNumber: number;
  source: string;
  present: boolean;
}

/** GET /opportunities/:id/offer-control. */
export interface OpportunityOfferControl {
  opportunity: { id: string; folder: string; code: string | null; category: OpportunityCategory };
  lastImport: { id: string; fileName: string; importedAt: string; records: number } | null;
  scopes: {
    scope: string;
    codes: string[];
    revisions: OfferControlRecord[];
    current: OfferControlRecord | null;
    result: OfferResult | null;
    warning: string | null;
    ambiguous: { codes: string[] } | null;
    noRecord: boolean;
  }[];
}

// Consulta (add-document-ingestion)

export type DocumentKind = 'client' | 'engineering' | 'supplier' | 'aneel' | 'proposal' | 'cost' | 'contract' | 'internal';

export interface KnowledgeFilterOptions {
  opportunities: { id: string; folder: string; client: string | null; code: string | null }[];
  clients: string[];
  kinds: { kind: DocumentKind; documents: number }[];
  voltagesKv: number[];
}

export interface KnowledgeFilters {
  opportunityIds?: string[];
  clients?: string[];
  kinds?: DocumentKind[];
  voltagesKv?: number[];
  from?: string | null;
  to?: string | null;
  currentOnly?: boolean;
}

export interface Citation {
  number: number;
  quote: string;
  chunkId: string;
  documentId: string;
  documentName: string;
  memberPath: string;
  fileId: string;
  filePath: string;
  locator: string;
  page: number | null;
  section: string | null;
  revision: string | null;
  deliveryDate: string | null;
  kind: DocumentKind;
  opportunityId: string;
  opportunityFolder: string;
  client: string | null;
  language: string | null;
  isCurrent: boolean;
}

export interface KnowledgeQuery {
  id: string;
  question: string;
  found: boolean;
  answer: string;
  citations: Citation[];
  rejected: number;
  passages: number;
  translation: string | null;
  message: string | null;
  createdAt: string;
}

export interface Translation { id: string; target: 'es' | 'pt'; text: string }

// Análise do RFP (add-rfp-analysis)

export type RequirementCategory = 'technical' | 'commercial' | 'contractual' | 'hse';
export type Compliance = 'complies' | 'deviation' | 'to_clarify';
export type RiskResponsible = 'contractor' | 'client' | 'shared' | 'not_defined';

export interface RfpCandidate {
  id: string; fileId: string; memberPath: string; name: string; path: string; folders: string[]; subtype: string | null; extension: string;
  revision: string | null; deliveryDate: string | null; pages: number | null; chunkCount: number; language: string | null; defaultSelected: boolean;
}

export interface WorkbookFact { id: string; label: string; value: string; sheet: string; cell: string | null }

interface RfpSource {
  id: string; position: number; documentId: string | null; fileId: string | null; memberPath: string; documentName: string; chunkId: string | null;
  locator: string; quote: string; filePath: string | null; revision: string | null; deliveryDate: string | null;
}

export interface RfpRequirement extends RfpSource {
  category: RequirementCategory; text: string; compliance: Compliance; complianceOrigin: 'suggested' | 'confirmed';
  suggestedCompliance: Compliance | null; justification: string | null; workbookFacts: WorkbookFact[]; confirmedAt: string | null; note: string | null;
}

export interface RfpRisk extends RfpSource { text: string; responsible: RiskResponsible; limit: string | null }

export interface RfpAnalysis {
  id: string; opportunityId: string; scope: string; documentIds: string[]; costExtractionId: string | null; taskId: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed'; requirements: number; risks: number; discarded: number;
  progress: { step?: string; document?: number; documents?: number; name?: string; assessed?: number; requirements?: number; errors?: string[] };
  createdAt: string; startedAt: string | null; finishedAt: string | null; error: string | null;
}

export interface RfpAnalysisView {
  analysis: RfpAnalysis | null;
  costWorkbook: { fileId: string | null; fileName: string; path: string | null; revision: string | null } | null;
  requirements: RfpRequirement[]; risks: RfpRisk[]; questions: RfpRequirement[];
  summary: { byCategory: Record<RequirementCategory, number>; byCompliance: Record<Compliance, number>; pendingConfirmation: number; unboundedContractorRisks: number } | null;
}

export interface DeliveryDocumentRef {
  id: string; familyKey: string; name: string; deliveryDate: string | null; revision: string | null; hash: string | null; removed: boolean;
  fileId: string; path: string; memberPath: string;
}

export interface ChangedPassage { key: string; locator: string; before: string; after: string; effect: string | null }

export interface DeliveryComparisonView {
  from: string; to: string; added: DeliveryDocumentRef[]; removed: DeliveryDocumentRef[];
  changed: { before: DeliveryDocumentRef; after: DeliveryDocumentRef; passages: ChangedPassage[]; truncated: boolean; note: string | null }[];
}

/* ---------- Página do projeto e clima (add-project-page) ---------- */

export type ProjectSectionId = 'general' | 'engineering' | 'scope' | 'commercial';
export type ScopeColumn = 'contractor' | 'client_supply' | 'excluded';

export interface ProjectField {
  key: string;
  section: ProjectSectionId;
  label: string;
  status: 'filled' | 'pending';
  value: string | null;
  reason: string | null;
  source: Source | null;
  column?: ScopeColumn;
}

export interface WorkbookRef { extractionId: string; fileId: string | null; fileName: string; path: string | null; revision: string | null; extractedAt: string | null }

/** GET /opportunities/:id/project. */
export interface ProjectPageView {
  opportunity: { id: string; folder: string; code: string | null; client: string | null; project: string | null; category: OpportunityCategory };
  scope: string;
  scopes: string[];
  workbook: WorkbookRef | null;
  fieldRun: { id: string; status: 'queued' | 'running' | 'completed' | 'failed'; createdAt: string; finishedAt: string | null; error: string | null; found: number; fields: number; rejected: number } | null;
  sections: { id: ProjectSectionId; fields: number; pending: number }[];
  fields: ProjectField[];
  pendingList: { key: string; section: ProjectSectionId; label: string; reason: string | null }[];
  offerControl: {
    lastImport: { id: string; fileName: string; importedAt: string; records: number } | null;
    codes: string[];
    current: OfferControlRecord | null;
    result: OfferResult | null;
    warning: string | null;
    revisions: OfferControlRecord[];
    noRecord: boolean;
    ambiguous: { codes: string[] } | null;
  };
}

export interface MonthlyClimate { month: number; rainMm: number | null; gustMs: number | null; years: number }
export interface PhaseWindow { phase: 'civil' | 'erection' | 'stringing'; firstMonth: number; lastMonth: number; from: string; to: string; monthsOfYear: number[]; sheets: string[]; startRef: string | null; endRef: string | null }

export interface ClimateCandidate {
  documentId: string; fileId: string; memberPath: string; name: string; path: string; section: string | null; revision: string | null; deliveryDate: string | null;
  axisName: string | null; axisRule: 'name' | 'longest' | null; axisLengthKm: number | null; municipalities: string[]; suggested: boolean; selected: boolean;
}

export interface ClimatePointView {
  id: string; origin: 'route' | 'municipalities'; documentId: string | null; label: string; latitude: number; longitude: number;
  axisName: string | null; axisLengthKm: number | null; municipalities: string[] | null; historyId: string | null; distanceKm: number | null;
  attemptedAt: string | null; error: string | null;
  history: { id: string; provider: string; latitude: number; longitude: number; gridLatitude: number | null; gridLongitude: number | null; elevation: number | null; startDate: string; endDate: string; monthly: MonthlyClimate[]; fetchedAt: string } | null;
  critical: { rain: number[]; gust: number[] } | null;
  comparison: { month: number; rainMm: number | null; lines: { line: number; text: string; source: string; band: { min: number | null; max: number | null } | null; differs: boolean | null }[] }[];
  comment: { text: string; coincidences: { kind: 'rain' | 'gust'; phase: PhaseWindow['phase']; months: number[] }[] } | null;
}

/** GET /opportunities/:id/climate. */
export interface ClimateView {
  provider: { name: string; label: string; historyUrl: string };
  period: { start: string; end: string };
  years: number;
  candidates: ClimateCandidate[];
  selection: { documentIds: string[]; confirmedAt: string } | null;
  municipalities: { names: string[]; origin: { kind: 'route' | 'project_field'; documentId: string | null; fileId: string | null; path: string | null } | null };
  workbook: WorkbookRef | null;
  startDate: { value: string; source: string } | null;
  windows: PhaseWindow[];
  commentUnavailable: string | null;
  points: ClimatePointView[];
  pending: string | null;
  callsToday: number;
  dailyLimit: number;
}

/* ---------- Dashboard da proposta (add-proposal-dashboard) ---------- */

export interface DashboardIndicator {
  key: string; label: string; value: number | null; display: string; status: 'ok' | 'unavailable'; reason: string | null; source: Source | null; note?: string | null;
}

export interface DashboardKpi {
  line: number; family: 'foundations' | 'erection' | 'stringing' | 'clamping'; name: string; unit: string; quantity: number; crews: number;
  startMonth: number | null; endMonth: number | null; months: number | null; matched: string | null;
  production: DashboardIndicator; unitCost: DashboardIndicator; unitSale: DashboardIndicator;
}

export interface DashboardSeries { name: string; values: number[]; source: Source }

export interface DashboardViewData {
  key: string; line: number | null; label: string; name: string | null;
  financial: DashboardIndicator[];
  cashFlow: { status: 'ok' | 'unavailable'; reason: string | null; months: { number: number; date: string | null; cost: number; sale: number; balance: number }[]; source: Source | null };
  unit: { key: string; label: string; unit: string; cost: DashboardIndicator; sale: DashboardIndicator }[];
  siteCamps: DashboardIndicator[];
  kpis: DashboardKpi[];
  histogram: { status: 'ok' | 'unavailable'; reason: string | null; unit: string; months: { number: number; date: string | null }[]; phases: DashboardSeries[]; total: DashboardSeries | null; equipment: DashboardSeries[] };
}

/** GET /opportunities/:id/dashboard. */
export interface DashboardView {
  scope: string; scopes: string[]; workbook: WorkbookRef | null; pending: string | null;
  reidi: { value: string; source: string } | null; fileModifiedAt: string | null;
  lines: { number: number; name: string }[];
  views: DashboardViewData[];
}

/* ---------- Montagem da proposta (add-proposal-assembly) ---------- */

export type DraftFileKind = 'PT' | 'PC' | 'histogram' | 'prices' | 'schedule';

export interface DraftField { key: string; label: string; line: number | null; status: 'filled' | 'pending'; value: string | null; reason: string | null; source: Source | null }
export interface DraftChange { key: string; label: string; line: number | null; kind: 'filled' | 'changed' | 'resolved' | 'pending'; before: string | null; after: string | null }

export interface ProposalDraft {
  id: string; opportunityId: string; scope: string; revision: number; status: 'draft' | 'approved'; folder: string;
  files: { kind: DraftFileKind; name: string }[]; fields: DraftField[]; leftovers: string[];
  complementary: { fileId: string; path: string }[]; changes: DraftChange[] | null;
  extractionId: string | null; createdAt: string; approvedAt: string | null;
}

/** GET /opportunities/:id/assembly. */
export interface AssemblyView {
  scope: string;
  scopes: string[];
  opportunity: ProjectPageView['opportunity'];
  workbook: WorkbookRef | null;
  offerControl: ProjectPageView['offerControl'];
  delivered: { id: string; path: string }[];
  templates: { PT: string | null; PC: string | null };
  nextRevision: number;
  defaultFolder: string;
  nextFiles: string[];
  drafts: ProposalDraft[];
}

export interface AssembleResult { draft: ProposalDraft; folder: string; files: ProposalDraft['files']; fields: DraftField[]; leftovers: string[]; changes: DraftChange[] | null }

export type ClientModelKind = 'prices' | 'schedule';

export interface ModelDocument { documentId: string; fileId: string; name: string; path: string; memberPath: string | null; deliveryDate: string | null; revision: string | null; kind: ClientModelKind | null }

export interface CostFact { id: string; label: string; value: number; sheet: string; cell: string; file: string; fileId: string | null; revision: string | null }

export interface PriceSuggestion {
  id: string; modelId: string; sheet: string; cell: string; rowText: string | null; fact: CostFact; reason: string | null;
  status: 'suggested' | 'confirmed' | 'rejected'; decidedAt: string | null;
}

export interface ClientModel {
  id: string; opportunityId: string; scope: string; kind: ClientModelKind; document: ModelDocument;
  status: 'chosen' | 'suggesting' | 'suggested' | 'failed'; taskId: string | null; error: string | null; chosenAt: string;
  suggestions: PriceSuggestion[];
}

/** GET /opportunities/:id/assembly/price-models. */
export interface PriceModelsView {
  documents: ModelDocument[];
  models: { kind: ClientModelKind; label: string; model: ClientModel | null }[];
}

/* ---------- Fichas FI.ELN.GEN-06.06 (add-opportunity-forms) ---------- */

export type FormId = 'A' | 'B' | 'C';

export interface FormValue { key: string; title: string; value: string | null; reason: string | null; source: Source | null }

export interface FormRiskSource { id: string; origin: 'rfp' | 'workbook'; text: string; ref: string; source: Source }
export interface FormRisk { id: string; position: number; topic: string; summary: string; sources: FormRiskSource[]; discarded: boolean }

export interface FormRiskRun {
  id: string; opportunityId: string; scope: string; status: 'queued' | 'running' | 'completed' | 'failed'; taskId: string | null;
  rfpAnalysisId: string | null; extractionId: string | null; candidates: number | null; dropped: number | null; error: string | null;
  createdAt: string; finishedAt: string | null;
}

export interface GeneratedForm {
  id: string; opportunityId: string; scope: string; form: FormId; folder: string; fileName: string;
  fields: (FormValue & { status: 'filled' | 'pending' })[]; manual: string[]; riskRunId: string | null; risks: number; createdAt: string;
}

/** GET /opportunities/:id/forms. */
export interface FormsView {
  scope: string;
  scopes: string[];
  opportunity: ProjectPageView['opportunity'];
  result: OfferResult | null;
  defaultFolder: string;
  forms: { form: FormId; title: string; template: string | null; blocked: string | null; hasRisks: boolean; fields: FormValue[]; manual: string[] }[];
  riskRun: FormRiskRun | null;
  risks: FormRisk[];
  generated: GeneratedForm[];
}

/* ---------- Cotações de fornecedores (add-supplier-quote-ranking) ---------- */

export type QuoteCondition = 'included' | 'not_included' | 'not_informed';
export type QuoteStatus = 'pending' | 'queued' | 'extracting' | 'extracted' | 'no_prices' | 'no_text' | 'failed';

export interface QuoteFileView {
  id: string; opportunityId: string; fileId: string; path: string; fileName: string; category: string; supplierFolder: string | null; lot: number | null;
  supersededBy: string | null; status: QuoteStatus; supplier: string; number: string | null; date: string | null; validUntil: string | null; validityDays: number | null;
  currency: string | null; taxes: QuoteCondition; taxRatePct: number | null; taxText: string | null; freight: QuoteCondition; freightValue: number | null;
  freightText: string | null; paymentText: string | null; total: number | null; itemsSum: number | null; droppedItems: number | null; error: string | null;
}

export interface QuoteRankRow {
  position: number | null; quoteId: string; supplier: string; itemId: string | null; description: string | null; price: number | null; taxes: number | null;
  basis: number | null; quantity: number | null; total: number | null; page: number | null; locator: string | null; notes: string[]; quoted: boolean;
}

export interface QuoteSupplierTotal {
  quoteId: string; supplier: string; items: number; of: number; itemsTotal: number; freight: number | null; total: number; quoted: number | null; partial: boolean; expired: boolean;
  validUntil: string | null; warnings: string[];
}

export interface QuoteToConfirm {
  matchId: string; compareItem: string; unit: string | null; supplier: string; description: string; itemUnit: string | null; reason: string | null;
  page: number | null; fileId: string | null; path: string | null;
}

export interface QuoteCategoryView {
  category: string;
  quotes: QuoteFileView[];
  normalization: { id: string; status: 'queued' | 'running' | 'completed' | 'failed'; error: string | null; dropped: number | null } | null;
  toConfirm: QuoteToConfirm[];
  items: { id: string; name: string; unit: string | null; ranking: QuoteRankRow[] }[];
  totals: QuoteSupplierTotal[];
}

/** GET /opportunities/:id/quotes. */
export interface QuotesView {
  scope: string; scopes: string[]; opportunity: ProjectPageView['opportunity']; today: string; basis: string;
  counts: { files: number; current: number; extracted: number; suppliers: number; unanalyzed: number };
  categories: QuoteCategoryView[];
}

/* ---------- Navegação de pastas para o registro (add-folder-browser) ---------- */

/**
 * GET /folders?path=: pastas do computador para registrar a pasta raiz (add-native-folder-browse). Sem caminho, "Este
 * computador" (as unidades ou os locais configurados); com caminho absoluto, as subpastas e os atalhos do Google Drive.
 */
export interface FolderListing {
  /** Caminho real da pasta aberta, ou null em "Este computador". */
  path: string | null;
  registered: boolean;
  /** A pasta aberta é uma pasta raiz removida: registrá-la reativa. */
  removed: boolean;
  /** Motivo pelo qual a pasta aberta não pode ser registrada, ou null. */
  blocked: string | null;
  /** De "Este computador" (path vazio) até a pasta aberta. */
  breadcrumb: { name: string; path: string }[];
  /** Pastas para abrir; shortcut marca o atalho do Drive, cujo path é o destino. */
  folders: { name: string; path: string; shortcut: boolean; registered: boolean; removed: boolean; containsRegistered: boolean }[];
}
