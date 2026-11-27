import type { IndicacaoVigente, VigenteResumo } from '../api/tipos';

export interface Escolha {
  /** Arquivo escolhido como vigente (o oficial). */
  vigente: string | null;
  /** Versão com REIDI e versão sem REIDI; uma delas, se indicada, é o vigente. */
  comReidi: string | null;
  semReidi: string | null;
}

/** Escolha da tela a partir da indicação gravada. */
export function escolhaInicial(ind: VigenteResumo[]): Escolha {
  const vig = ind.find((v) => v.papel === 'vigente');
  return {
    vigente: vig?.arquivoId ?? null,
    comReidi: ind.find((v) => v.reidi === 'com_reidi')?.arquivoId ?? null,
    semReidi: ind.find((v) => v.reidi === 'sem_reidi')?.arquivoId ?? null,
  };
}

/** Converte a escolha da tela na indicação da API, ou devolve o motivo de não poder gravar. */
export function montarIndicacao(escopo: string, e: Escolha): { indicacao: IndicacaoVigente } | { erro: string } {
  if (!e.vigente) return { erro: 'Escolha a versão vigente.' };
  if (e.comReidi && e.comReidi === e.semReidi) return { erro: 'A mesma versão não pode ser com e sem REIDI.' };
  if ((e.comReidi || e.semReidi) && e.vigente !== e.comReidi && e.vigente !== e.semReidi) {
    return { erro: 'A versão vigente deve ser a versão com REIDI ou a versão sem REIDI indicada.' };
  }
  const reidi = e.vigente === e.comReidi ? 'com_reidi' : e.vigente === e.semReidi ? 'sem_reidi' : null;
  const outra = reidi === 'com_reidi' ? e.semReidi : reidi === 'sem_reidi' ? e.comReidi : null;
  return {
    indicacao: {
      escopo,
      vigente: { arquivoId: e.vigente, reidi },
      variante: outra ? { arquivoId: outra, reidi: reidi === 'com_reidi' ? 'sem_reidi' : 'com_reidi' } : null,
    },
  };
}
