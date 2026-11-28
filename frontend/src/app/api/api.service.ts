import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Arquivo, ConferenciaExtracao, EstudoCusto, IndicacaoVigente, Oportunidade, PastaRaiz, TarefaResumo } from './tipos';

/** Mensagem de erro da API para mostrar ao usuário. */
export function mensagemErro(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const m = (e.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(m)) return m.join(' ');
    if (typeof m === 'string') return m;
    if (e.status === 0) return 'Não foi possível falar com a API.';
    return `Erro ${e.status} na API.`;
  }
  return e instanceof Error ? e.message : String(e);
}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  pastas() {
    return firstValueFrom(this.http.get<PastaRaiz[]>('/api/pastas'));
  }

  registrarPasta(caminho: string) {
    return firstValueFrom(this.http.post<{ pasta: PastaRaiz; tarefa: TarefaResumo; jaRegistrada: boolean }>('/api/pastas', { caminho }));
  }

  verificarAlteracoes(pastaId: string) {
    return firstValueFrom(this.http.post<{ tarefa: TarefaResumo; criada: boolean }>(`/api/pastas/${pastaId}/inventarios`, {}));
  }

  oportunidades() {
    return firstValueFrom(this.http.get<Oportunidade[]>('/api/oportunidades'));
  }

  oportunidade(id: string) {
    return firstValueFrom(this.http.get<Oportunidade>(`/api/oportunidades/${id}`));
  }

  arquivos(id: string) {
    return firstValueFrom(this.http.get<Arquivo[]>(`/api/oportunidades/${id}/arquivos`));
  }

  estudoCusto(id: string) {
    return firstValueFrom(this.http.get<EstudoCusto>(`/api/oportunidades/${id}/estudo-custo`));
  }

  indicarVigente(id: string, ind: IndicacaoVigente) {
    return firstValueFrom(this.http.put<EstudoCusto>(`/api/oportunidades/${id}/estudo-custo/vigente`, ind));
  }

  /** Conferência da extração da planilha vigente do escopo. */
  conferenciaExtracao(id: string, escopo: string) {
    return firstValueFrom(this.http.get<ConferenciaExtracao>(`/api/oportunidades/${id}/extracao`, { params: { escopo } }));
  }

  /** Põe na fila a extração da planilha vigente do escopo. */
  extrair(id: string, escopo: string, forcar = false) {
    return firstValueFrom(this.http.post<{ tarefa: { id: string; situacao: string }; criada: boolean }>(`/api/oportunidades/${id}/extracao`, { escopo, forcar }));
  }

  /** Endereço do arquivo original, servido só para leitura. */
  urlArquivo(arquivoId: string): string {
    return `/api/arquivos/${arquivoId}/conteudo`;
  }
}
