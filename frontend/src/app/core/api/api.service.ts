import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  CostStudy,
  CostStudySelectionInput,
  EnqueueResult,
  ExtractionReview,
  KnowledgeFilterOptions,
  KnowledgeFilters,
  KnowledgeQuery,
  Opportunity,
  OpportunityFile,
  OpportunityOfferControl,
  RegisterRootFolderResult,
  RequestExtractionResult,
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

  registerRootFolder(path: string) {
    return firstValueFrom(this.http.post<RegisterRootFolderResult>('/api/root-folders', { path }));
  }

  /** Põe na fila um novo inventário da pasta raiz. */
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
}
