import { Injectable, signal } from '@angular/core';
import type { Opportunity } from '../api/api.types';

/** Oportunidade aberta, identificada no cabeçalho. Nula na lista de oportunidades. */
@Injectable({ providedIn: 'root' })
export class CurrentOpportunity {
  readonly value = signal<Opportunity | null>(null);
}
