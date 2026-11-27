/** Leitura do nome da pasta de primeiro nível de uma oportunidade (tarefa 3.2). */

export type Categoria = 'proposta' | 'estudo_leilao' | 'fora_do_padrao';

export interface NomeOportunidade {
  categoria: Categoria;
  codigo: string | null;
  tipo: string | null;
  cliente: string | null;
  empreendimento: string | null;
}

/** Tipos de projeto que aparecem nos nomes de pasta. Mais de um tipo é unido por " + " (por exemplo "BESS + HV"). */
export const TIPOS = new Set(['LT', 'HV', 'BESS', 'UTE']);

const PROPOSTA_RE = /^(\d{4})-(\d{3})\s*-\s*(.*)$/;
const LEILAO_RE = /^(\d{3})-(\d{4})$/;
/** Separador entre partes: hífen ou travessão com espaço em pelo menos um dos lados ("HV- AXIA", "2026-026- LT"). */
const SEP_RE = /\s+[-–]\s*|\s*[-–]\s+/;

/**
 * Padrão `AAAA-NNN - TIPO - CLIENTE - EMPREENDIMENTO`. O empreendimento pode ter hífens
 * ("Ribeirão Preto - Santa Bárbara D´Oeste"), por isso é o restante do nome.
 * Estudos de leilão: `NNN-AAAA` ("004-2026"), com cliente e empreendimento pendentes.
 */
export function lerNomeOportunidade(nome: string): NomeOportunidade {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  if (LEILAO_RE.test(limpo)) {
    return { categoria: 'estudo_leilao', codigo: limpo, tipo: null, cliente: null, empreendimento: null };
  }
  const m = PROPOSTA_RE.exec(limpo);
  if (!m) return { categoria: 'fora_do_padrao', codigo: null, tipo: null, cliente: null, empreendimento: null };
  const codigo = `${m[1]}-${m[2]}`;
  // Consome as partes do início (tipos e cliente) e mantém o restante como está escrito.
  let resto = m[3].trim();
  const proxima = (): string | null => {
    if (!resto) return null;
    const sep = new RegExp(SEP_RE.source).exec(resto);
    const parte = (sep ? resto.slice(0, sep.index) : resto).trim();
    resto = sep ? resto.slice(sep.index + sep[0].length).trim() : '';
    return parte;
  };
  const tipos: string[] = [];
  let parte = proxima();
  while (parte !== null && TIPOS.has(parte.toUpperCase())) { tipos.push(parte.toUpperCase()); parte = proxima(); }
  if (!tipos.length || !parte) {
    return { categoria: 'fora_do_padrao', codigo, tipo: tipos.join(' + ') || null, cliente: null, empreendimento: null };
  }
  return { categoria: 'proposta', codigo, tipo: tipos.join(' + '), cliente: parte, empreendimento: resto || null };
}
