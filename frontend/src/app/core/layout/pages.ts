import { InjectionToken } from '@angular/core';

export type PageId = 'project' | 'dashboard' | 'quotes' | 'query';

export interface Page {
  id: PageId;
  label: string;
  icon: string;
  /** Falso enquanto a mudança que implementa a página não chegou: o item aparece desabilitado. */
  available: boolean;
  /** Mudança OpenSpec que entrega a página. */
  change: string;
}

/** As quatro páginas de uma oportunidade aberta, na ordem do protótipo. */
export const DEFAULT_PAGES: readonly Page[] = [
  { id: 'project', label: 'Projeto', icon: 'ph-file-text', available: false, change: 'add-project-page' },
  { id: 'dashboard', label: 'Dashboard', icon: 'ph-chart-bar', available: false, change: 'add-proposal-dashboard' },
  { id: 'quotes', label: 'Cotações', icon: 'ph-scales', available: false, change: 'add-supplier-quote-ranking' },
  { id: 'query', label: 'Consulta', icon: 'ph-chat-circle-text', available: false, change: 'add-document-ingestion' },
];

export const PAGES = new InjectionToken<readonly Page[]>('PAGES', { factory: () => DEFAULT_PAGES });

/** Chave da última página aberta, lembrada entre visitas. */
export const LAST_PAGE_KEY = 'rag-ofertas:last-page';
