import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { PAGES } from './core/layout/pages';
import { AssemblyPage } from './features/assembly/assembly-page';
import { FormsPage } from './features/forms/forms-page';
import { QuotesPage } from './features/quotes/quotes-page';
import { CostWorkbookPage } from './features/cost-workbook/cost-workbook-page';
import { DashboardPage } from './features/dashboard/dashboard-page';
import { OpportunitiesPage } from './features/opportunities/opportunities-page';
import { OpportunityPage } from './features/opportunity/opportunity-page';
import { Overview } from './features/opportunity/overview';
import { ProjectPage } from './features/project/project-page';
import { QueryPage } from './features/query/query-page';
import { RfpPage } from './features/rfp/rfp-page';

/** Página ainda não disponível: volta para a oportunidade. */
const pageAvailable: CanActivateFn = (route) => {
  const id = route.paramMap.get('page');
  const ok = inject(PAGES).some((p) => p.id === id && p.available);
  return ok || inject(Router).createUrlTree(['/opportunities', route.parent?.paramMap.get('id')]);
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'opportunities' },
  { path: 'opportunities', component: OpportunitiesPage, title: 'Oportunidades · RAG-Ofertas' },
  {
    path: 'opportunities/:id',
    component: OpportunityPage,
    children: [
      { path: '', component: Overview, title: 'Oportunidade · RAG-Ofertas' },
      { path: 'project', component: ProjectPage, title: 'Projeto · RAG-Ofertas' },
      { path: 'dashboard', component: DashboardPage, title: 'Dashboard · RAG-Ofertas' },
      { path: 'cost-workbook', component: CostWorkbookPage, title: 'Planilha vigente · RAG-Ofertas' },
      { path: 'query', component: QueryPage, title: 'Consulta · RAG-Ofertas' },
      { path: 'rfp', component: RfpPage, title: 'Análise do RFP · RAG-Ofertas' },
      { path: 'assembly', component: AssemblyPage, title: 'Montar proposta · RAG-Ofertas' },
      { path: 'forms', component: FormsPage, title: 'Fichas · RAG-Ofertas' },
      { path: 'quotes', component: QuotesPage, title: 'Cotações · RAG-Ofertas' },
      // Projeto, Dashboard, Cotações e Consulta: cada mudança registra o seu componente aqui.
      { path: ':page', canActivate: [pageAvailable], children: [] },
    ],
  },
  { path: '**', redirectTo: 'opportunities' },
];
