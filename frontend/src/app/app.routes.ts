import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { PAGINAS } from './layout/paginas';
import { OportunidadePage } from './paginas/oportunidade';
import { OportunidadesPage } from './paginas/oportunidades';
import { PlanilhaVigentePage } from './paginas/planilha-vigente';
import { VisaoGeral } from './paginas/visao-geral';

/** Página ainda não disponível: volta para a oportunidade. */
const paginaDisponivel: CanActivateFn = (rota) => {
  const id = rota.paramMap.get('pagina');
  const ok = inject(PAGINAS).some((p) => p.id === id && p.disponivel);
  return ok || inject(Router).createUrlTree(['/oportunidades', rota.parent?.paramMap.get('id')]);
};

export const routes: Routes = [
  { path: '', component: OportunidadesPage, title: 'Oportunidades · RAG-Ofertas' },
  {
    path: 'oportunidades/:id',
    component: OportunidadePage,
    children: [
      { path: '', component: VisaoGeral, title: 'Oportunidade · RAG-Ofertas' },
      { path: 'planilha-vigente', component: PlanilhaVigentePage, title: 'Planilha vigente · RAG-Ofertas' },
      // Projeto, Dashboard, Cotações e Consulta: cada mudança registra o seu componente aqui.
      { path: ':pagina', canActivate: [paginaDisponivel], children: [] },
    ],
  },
  { path: '**', redirectTo: '' },
];
