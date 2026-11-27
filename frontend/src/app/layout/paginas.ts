import { InjectionToken } from '@angular/core';

export type IdPagina = 'projeto' | 'dashboard' | 'cotacoes' | 'consulta';

export interface Pagina {
  id: IdPagina;
  rotulo: string;
  icone: string;
  /** Falso enquanto a mudança que implementa a página não chegou: o item aparece desabilitado. */
  disponivel: boolean;
  /** Mudança OpenSpec que entrega a página. */
  mudanca: string;
}

/** As quatro páginas de uma oportunidade aberta, na ordem do protótipo. */
export const PAGINAS_PADRAO: readonly Pagina[] = [
  { id: 'projeto', rotulo: 'Projeto', icone: 'ph-file-text', disponivel: false, mudanca: 'add-project-page' },
  { id: 'dashboard', rotulo: 'Dashboard', icone: 'ph-chart-bar', disponivel: false, mudanca: 'add-proposal-dashboard' },
  { id: 'cotacoes', rotulo: 'Cotações', icone: 'ph-scales', disponivel: false, mudanca: 'add-supplier-quote-ranking' },
  { id: 'consulta', rotulo: 'Consulta', icone: 'ph-chat-circle-text', disponivel: false, mudanca: 'add-document-ingestion' },
];

export const PAGINAS = new InjectionToken<readonly Pagina[]>('PAGINAS', { factory: () => PAGINAS_PADRAO });

/** Chave da última página aberta, lembrada entre visitas. */
export const CHAVE_ULTIMA_PAGINA = 'rag-ofertas:ultima-pagina';
