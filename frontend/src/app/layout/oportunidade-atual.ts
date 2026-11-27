import { Injectable, signal } from '@angular/core';
import type { Oportunidade } from '../api/tipos';

/** Oportunidade aberta, identificada no cabeçalho. Nula na lista de oportunidades. */
@Injectable({ providedIn: 'root' })
export class OportunidadeAtual {
  readonly valor = signal<Oportunidade | null>(null);
}
