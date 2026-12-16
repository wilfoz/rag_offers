import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AssembleResult,
  AttachResponse,
  ProposalDocumentsView,
  ProposalWorkbookView,
  FolderListing,
  QuotesView,
  FormId,
  FormRisk,
  FormsView,
  GeneratedForm,
  AssemblyView,
  CostStudy,
  CostStudySelectionInput,
  EnqueueResult,
  DeliveryComparisonView,
  ExtractionReview,
  KnowledgeFilterOptions,
  KnowledgeFilters,
  KnowledgeQuery,
  PriceModelsView,
  PriceSuggestion,
  ProposalDraft,
  ClientModel,
  Opportunity,
  OpportunityFile,
  OpportunityOfferControl,
  RegisterRootFolderResult,
  RequestExtractionResult,
  RfpAnalysisView,
  RfpCandidate,
  RfpRequirement,
  ClimateView,
  DashboardView,
  Compliance,
  ProjectPageView,
  RootFolder,
  Task,
  Translation,
} from './api.types';

/** Mensagem de erro da API para mostrar ao usuário. */
export function errorMessage(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const m = (e.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(m)) return m.join(' ');
    if (typeof m === 'string') return m;
    if (e.status === 0) return 'Não foi possível falar com a API.';
    return `Erro ${e.status} na API.`;
  }
  return e instanceof Error ? e.message : String(e);
}

/** Cliente HTTP da API (prefixo /api). */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  rootFolders() {
    return firstValueFrom(this.http.get<RootFolder[]>('/api/root-folders'));
  }

  /** Subpastas de uma pasta dentro da pasta de propostas montada (navegação do registro). */
  browseFolders(path: string) {
    return firstValueFrom(this.http.get<FolderListing>('/api/folders', { params: { path } }));
  }

  registerRootFolder(path: string) {
    return firstValueFrom(this.http.post<RegisterRootFolderResult>('/api/root-folders', { path }));
  }

  /** Põe na fila um novo inventário da pasta raiz. */
  /** Remove (desativa) a pasta raiz; os dados ficam guardados e os originais não são tocados. */
  removeRootFolder(rootFolderId: string) {
    return firstValueFrom(this.http.delete<{ rootFolder: RootFolder; cancelledTasks: number }>(`/api/root-folders/${rootFolderId}`));
  }

  /** Apaga os dados de uma pasta removida; `name` é o nome da pasta digitado pelo usuário. */
  purgeRootFolder(rootFolderId: string, name: string) {
    return firstValueFrom(this.http.post<{ rootFolderId: string; name: string; files: number }>(`/api/root-folders/${rootFolderId}/purge`, { name }));
  }

  checkForChanges(rootFolderId: string) {
    return firstValueFrom(this.http.post<EnqueueResult>(`/api/root-folders/${rootFolderId}/inventories`, {}));
  }

  opportunities() {
    return firstValueFrom(this.http.get<Opportunity[]>('/api/opportunities'));
  }

  opportunity(id: string) {
    return firstValueFrom(this.http.get<Opportunity>(`/api/opportunities/${id}`));
  }

  files(id: string) {
    return firstValueFrom(this.http.get<OpportunityFile[]>(`/api/opportunities/${id}/files`));
  }

  costStudy(id: string) {
    return firstValueFrom(this.http.get<CostStudy>(`/api/opportunities/${id}/cost-study`));
  }

  selectCostStudy(id: string, input: CostStudySelectionInput) {
    return firstValueFrom(this.http.put<CostStudy>(`/api/opportunities/${id}/cost-study/selection`, input));
  }

  /** Conferência da extração da planilha vigente do escopo. */
  extractionReview(id: string, scope: string) {
    return firstValueFrom(this.http.get<ExtractionReview>(`/api/opportunities/${id}/extraction`, { params: { scope } }));
  }

  /** Põe na fila a extração da planilha vigente do escopo. */
  requestExtraction(id: string, scope: string, force = false) {
    return firstValueFrom(this.http.post<RequestExtractionResult>(`/api/opportunities/${id}/extraction`, { scope, force }));
  }

  /** Controle de Ofertas da oportunidade, por escopo. */
  offerControl(id: string) {
    return firstValueFrom(this.http.get<OpportunityOfferControl>(`/api/opportunities/${id}/offer-control`));
  }

  task(id: string) {
    return firstValueFrom(this.http.get<Task>(`/api/tasks/${id}`));
  }

  /** Endereço do arquivo original, servido só para leitura. */
  fileContentUrl(fileId: string): string {
    return `/api/files/${fileId}/content`;
  }

  /** Opções dos filtros da Consulta: oportunidades com documentos, clientes, tipos e tensões. */
  knowledgeFilters() {
    return firstValueFrom(this.http.get<KnowledgeFilterOptions>('/api/knowledge/filters'));
  }

  /** Pergunta à base: resposta só com fonte; sem fonte, "informação não encontrada". */
  ask(question: string, filters: KnowledgeFilters) {
    return firstValueFrom(this.http.post<KnowledgeQuery>('/api/knowledge/queries', { question, filters }));
  }

  /** Tradução da resposta (os trechos citados ficam no idioma original). */
  translateAnswer(id: string, target: 'es' | 'pt' = 'es') {
    return firstValueFrom(this.http.post<Translation>(`/api/knowledge/queries/${id}/translation`, { target }));
  }

  /** Escopos com documentos do cliente (os lotes, nos estudos de leilão). */
  rfpScopes(id: string) {
    return firstValueFrom(this.http.get<{ scope: string; documents: number }[]>(`/api/opportunities/${id}/rfp-analysis/scopes`));
  }

  rfpDocuments(id: string, scope: string) {
    return firstValueFrom(this.http.get<RfpCandidate[]>(`/api/opportunities/${id}/rfp-analysis/documents`, { params: { scope } }));
  }

  /** Põe na fila a geração da matriz com os documentos escolhidos. */
  requestRfpAnalysis(id: string, scope: string, documentIds: string[]) {
    return firstValueFrom(this.http.post<{ analysisId: string; taskId: string; created: boolean }>(`/api/opportunities/${id}/rfp-analysis`, { scope, documentIds }));
  }

  rfpAnalysis(id: string, scope: string) {
    return firstValueFrom(this.http.get<RfpAnalysisView>(`/api/opportunities/${id}/rfp-analysis`, { params: { scope } }));
  }

  /** Confirmação do atendimento pelo orçamentista. */
  confirmCompliance(requirementId: string, compliance: Compliance, note: string | null) {
    return firstValueFrom(this.http.put<RfpRequirement>(`/api/rfp-requirements/${requirementId}/compliance`, { compliance, note }));
  }

  exportRfpAnalysis(analysisId: string) {
    return firstValueFrom(this.http.post<{ path: string; requirements: number; risks: number; questions: number }>(`/api/rfp-analyses/${analysisId}/export`, {}));
  }

  deliveries(id: string, scope: string) {
    return firstValueFrom(this.http.get<{ date: string; documents: number }[]>(`/api/opportunities/${id}/deliveries`, { params: { scope } }));
  }

  deliveryComparison(id: string, scope: string, from: string, to: string) {
    return firstValueFrom(this.http.get<DeliveryComparisonView>(`/api/opportunities/${id}/delivery-comparison`, { params: { scope, from, to } }));
  }

  requestChangeEffects(id: string, scope: string, from: string, to: string) {
    return firstValueFrom(this.http.post<{ taskId: string; created: boolean }>(`/api/opportunities/${id}/delivery-comparison/effects`, { scope, from, to }));
  }

  // Página do projeto e clima (add-project-page).

  projectPage(id: string, scope: string) {
    return firstValueFrom(this.http.get<ProjectPageView>(`/api/opportunities/${id}/project`, { params: { scope } }));
  }

  fillProjectFields(id: string, scope: string) {
    return firstValueFrom(this.http.post<{ runId: string | null; taskId: string; created: boolean }>(`/api/opportunities/${id}/project/fields`, { scope }));
  }

  // Documentos da proposta e planilha-modelo (add-proposal-documents).

  proposalDocuments(id: string) {
    return firstValueFrom(this.http.get<ProposalDocumentsView>(`/api/opportunities/${id}/proposal-documents`));
  }

  attachDocuments(id: string, fileIds: string[]) {
    return firstValueFrom(this.http.post<AttachResponse>(`/api/opportunities/${id}/proposal-documents`, { fileIds }));
  }

  detachDocument(id: string, fileId: string) {
    return firstValueFrom(this.http.delete<{ detached: true; cancelled: number }>(`/api/opportunities/${id}/proposal-documents/${fileId}`));
  }

  proposalWorkbook(id: string) {
    return firstValueFrom(this.http.get<ProposalWorkbookView>(`/api/opportunities/${id}/proposal-workbook`));
  }

  chooseCostTemplate(id: string, scope: string, fileName: string) {
    return firstValueFrom(this.http.put<ProposalWorkbookView>(`/api/opportunities/${id}/cost-template`, { scope, fileName }));
  }

  removeCostTemplate(id: string, scope: string) {
    return firstValueFrom(this.http.delete<ProposalWorkbookView>(`/api/opportunities/${id}/cost-template`, { params: { scope } }));
  }

  climate(id: string, scope: string) {
    return firstValueFrom(this.http.get<ClimateView>(`/api/opportunities/${id}/climate`, { params: { scope } }));
  }

  setClimateRoutes(id: string, scope: string, documentIds: string[]) {
    return firstValueFrom(this.http.put<ClimateView>(`/api/opportunities/${id}/climate/routes`, { scope, documentIds }));
  }

  refreshClimate(id: string, scope: string) {
    return firstValueFrom(this.http.post<ClimateView>(`/api/opportunities/${id}/climate`, { scope }));
  }

  // Dashboard da proposta (add-proposal-dashboard).

  dashboard(id: string, scope: string) {
    return firstValueFrom(this.http.get<DashboardView>(`/api/opportunities/${id}/dashboard`, { params: { scope } }));
  }


  // Montagem da proposta (add-proposal-assembly).

  assembly(id: string, scope: string) {
    return firstValueFrom(this.http.get<AssemblyView>(`/api/opportunities/${id}/assembly`, { params: { scope } }));
  }

  assemble(id: string, input: { scope: string; folder?: string; complementaryFileIds?: string[] }) {
    return firstValueFrom(this.http.post<AssembleResult>(`/api/opportunities/${id}/assembly`, input));
  }

  approveDraft(draftId: string) {
    return firstValueFrom(this.http.post<ProposalDraft>(`/api/proposal-drafts/${draftId}/approve`, {}));
  }

  /** Endereço do arquivo gerado de uma revisão (download). */
  draftFileUrl(draftId: string, name: string): string {
    return `/api/proposal-drafts/${draftId}/files/${encodeURIComponent(name)}`;
  }

  priceModels(id: string, scope: string) {
    return firstValueFrom(this.http.get<PriceModelsView>(`/api/opportunities/${id}/assembly/price-models`, { params: { scope } }));
  }

  choosePriceModel(id: string, input: { scope: string; kind: string; documentId: string }) {
    return firstValueFrom(this.http.post<Omit<ClientModel, 'suggestions'>>(`/api/opportunities/${id}/assembly/price-models`, input));
  }

  suggestPriceMapping(modelId: string) {
    return firstValueFrom(this.http.post<{ taskId: string; created: boolean }>(`/api/price-models/${modelId}/suggestions`, {}));
  }

  decidePriceSuggestion(id: string, status: PriceSuggestion['status']) {
    return firstValueFrom(this.http.put<PriceSuggestion>(`/api/price-suggestions/${id}`, { status }));
  }

  // Fichas FI.ELN.GEN-06.06 (add-opportunity-forms).

  forms(id: string, scope: string) {
    return firstValueFrom(this.http.get<FormsView>(`/api/opportunities/${id}/forms`, { params: { scope } }));
  }

  proposeFormRisks(id: string, scope: string) {
    return firstValueFrom(this.http.post<{ runId: string | null; taskId: string; created: boolean }>(`/api/opportunities/${id}/forms/risks`, { scope }));
  }

  discardFormRisk(riskId: string, discarded: boolean) {
    return firstValueFrom(this.http.put<FormRisk>(`/api/form-risks/${riskId}`, { discarded }));
  }

  generateForm(id: string, input: { scope: string; form: FormId; folder?: string }) {
    return firstValueFrom(this.http.post<GeneratedForm>(`/api/opportunities/${id}/forms`, input));
  }

  /** Endereço do arquivo da ficha gerada (download). */
  formFileUrl(formId: string): string {
    return `/api/opportunity-forms/${formId}/file`;
  }

  // Cotações de fornecedores (add-supplier-quote-ranking).

  quotes(id: string, scope: string) {
    return firstValueFrom(this.http.get<QuotesView>(`/api/opportunities/${id}/quotes`, { params: { scope } }));
  }

  extractQuotes(id: string, scope: string, category?: string) {
    return firstValueFrom(this.http.post<{ extraction: number; analysis: number; waitingAnalysis: number }>(`/api/opportunities/${id}/quotes/extract`, { scope, category }));
  }

  normalizeQuotes(id: string, scope: string, category: string) {
    return firstValueFrom(this.http.post<{ taskId: string; created: boolean }>(`/api/opportunities/${id}/quotes/normalize`, { scope, category }));
  }

  decideQuoteMatch(matchId: string, status: 'confirmed' | 'rejected' | 'proposed') {
    return firstValueFrom(this.http.put<{ id: string; status: string }>(`/api/quote-matches/${matchId}`, { status }));
  }
}
