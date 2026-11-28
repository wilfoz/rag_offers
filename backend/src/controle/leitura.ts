// Leitura da aba PROGRAMACIÓN do Controle de Ofertas (add-offer-control-import, tarefas 1.1 e 1.3).
// As colunas são localizadas pelos rótulos do cabeçalho; linhas que repetem o cabeçalho são ignoradas.
import { abrirPastaDeTrabalho, letraColuna, normalizarRotulo, serialParaData, type Aba } from '@rag-ofertas/planilhas';

export const ABA_CONTROLE = 'PROGRAMACIÓN';

/** Campo → rótulos aceitos no cabeçalho (comparação sem acento e sem caixa). */
const COLUNAS = {
  ano: ['ANO'],
  codigo: ['CODIGO'],
  area: ['AREA LIDER', 'AREA'],
  cliente: ['CLIENTE'],
  projeto: ['PROYECTO'],
  data_entrega: ['FECHA DE ENTREGA'],
  ano_apresentacao: ['ANO DE APRESENTACAO'],
  valor_estimado: ['VALOR ESTIMADO', 'VALOR PRESENTADO'],
  observacao: ['OBSERVACION'],
  situacao: ['STATUS'],
  filtro: ['FILTRO'],
} as const;
type Campo = keyof typeof COLUNAS;
const OBRIGATORIAS: Campo[] = ['ano', 'codigo', 'cliente', 'projeto', 'data_entrega', 'situacao'];

export interface RegistroControle {
  /** Chave estável: ano | código | data (ou texto da data) | ordem entre os iguais. */
  chave: string;
  ano: number;
  codigo_texto: string | null;
  codigo_numero: number | null;
  codigo_sufixo: string | null;
  area: string | null;
  cliente: string | null;
  projeto: string | null;
  data_entrega: string | null;
  data_entrega_texto: string | null;
  ano_apresentacao: number | null;
  valor_estimado: number | null;
  valor_texto: string | null;
  observacao: string | null;
  situacao: string | null;
  filtro: number | null;
  linha: number;
  origem: string;
}

export interface LeituraControle {
  registros: RegistroControle[];
  colunas: Record<string, string>;
  linhaCabecalho: number;
  cabecalhosRepetidos: number[];
}

/** Texto da célula, com quebras de linha como "\n" e espaços das pontas removidos. */
export function textoCelula(v: unknown): string | null {
  if (v == null) return null;
  const t = String(v).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n').trim();
  return t || null;
}

/** "70-2" → 70 e "2"; "26A" → 26 e "A"; 50 → 50; "XXX" → sem número. */
export function decomporCodigo(v: unknown): { texto: string | null; numero: number | null; sufixo: string | null } {
  if (typeof v === 'number' && Number.isFinite(v)) return { texto: String(v), numero: Math.trunc(v), sufixo: Number.isInteger(v) ? null : String(v).split('.')[1] };
  const t = textoCelula(v);
  if (!t) return { texto: null, numero: null, sufixo: null };
  const m = /^0*(\d+)\s*[-/. ]?\s*(.*)$/.exec(t);
  if (!m) return { texto: t, numero: null, sufixo: null };
  return { texto: t, numero: Number(m[1]), sufixo: m[2].trim() || null };
}

/** Data de entrega: número de série do Excel, ou a primeira data dd/mm/aaaa de um texto. */
export function lerData(v: unknown): { data: string | null; texto: string | null } {
  const d = serialParaData(v);
  if (d) return { data: d, texto: null };
  const t = textoCelula(v);
  if (!t) return { data: null, texto: null };
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  return { data: m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null, texto: t };
}

const ehCabecalho = (a: Aba, r: number, cAno: number) => normalizarRotulo(a.texto(r, cAno)) === 'ANO';

export function lerControleDeAba(a: Aba, arquivo: string): LeituraControle {
  // Cabeçalho: primeira linha com ANO e CODIGO.
  let cab = -1;
  for (const r of a.linhas()) {
    const textos = a.linha(r).map((c) => (typeof c.v === 'string' ? normalizarRotulo(c.v) : ''));
    if (textos.includes('ANO') && textos.includes('CODIGO')) { cab = r; break; }
  }
  if (cab < 0) throw new Error(`Cabeçalho (ANO, CODIGO) não encontrado na aba ${ABA_CONTROLE}`);
  const col: Partial<Record<Campo, number>> = {};
  for (const x of a.linha(cab)) {
    if (typeof x.v !== 'string') continue;
    const t = normalizarRotulo(x.v);
    for (const [campo, rotulos] of Object.entries(COLUNAS) as [Campo, readonly string[]][]) {
      if (col[campo] == null && rotulos.some((rot) => t === rot)) col[campo] = x.c;
    }
  }
  const faltam = OBRIGATORIAS.filter((c) => col[c] == null);
  if (faltam.length) throw new Error(`Colunas não encontradas no cabeçalho da aba ${ABA_CONTROLE}: ${faltam.join(', ')}`);
  const v = (r: number, campo: Campo) => (col[campo] != null ? a.valor(r, col[campo]!) : undefined);
  const out: RegistroControle[] = [];
  const repetidos: number[] = [];
  const vistos = new Map<string, number>();
  for (const r of a.linhas()) {
    if (r <= cab) continue;
    if (ehCabecalho(a, r, col.ano!)) { repetidos.push(r); continue; }
    const ano = v(r, 'ano');
    if (typeof ano !== 'number' || !Number.isInteger(ano)) continue;
    const cod = decomporCodigo(v(r, 'codigo'));
    const data = lerData(v(r, 'data_entrega'));
    const base = `${ano}|${cod.texto ?? ''}|${data.data ?? data.texto ?? ''}`;
    const ordem = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, ordem);
    const valor = v(r, 'valor_estimado');
    const filtro = v(r, 'filtro');
    const anoAp = v(r, 'ano_apresentacao');
    out.push({
      chave: `${base}|${ordem}`, ano,
      codigo_texto: cod.texto, codigo_numero: cod.numero, codigo_sufixo: cod.sufixo,
      area: textoCelula(v(r, 'area')), cliente: textoCelula(v(r, 'cliente')), projeto: textoCelula(v(r, 'projeto')),
      data_entrega: data.data, data_entrega_texto: data.texto,
      ano_apresentacao: typeof anoAp === 'number' ? anoAp : null,
      valor_estimado: typeof valor === 'number' && Number.isFinite(valor) ? valor : null,
      valor_texto: typeof valor === 'number' ? null : textoCelula(valor),
      observacao: textoCelula(v(r, 'observacao')), situacao: textoCelula(v(r, 'situacao'))?.toUpperCase() ?? null,
      filtro: typeof filtro === 'number' ? filtro : null,
      linha: r, origem: `${arquivo} · ${ABA_CONTROLE}!A${r}`,
    });
  }
  const letras = Object.fromEntries(Object.entries(col).map(([k, c]) => [k, letraColuna(c as number)]));
  return { registros: out, colunas: letras, linhaCabecalho: cab, cabecalhosRepetidos: repetidos };
}

/** Abre o arquivo só para leitura e lê a aba PROGRAMACIÓN. */
export function lerControle(origem: string | Uint8Array, nomeArquivo: string): LeituraControle {
  const wb = abrirPastaDeTrabalho(origem);
  const nome = wb.abas.find((x) => normalizarRotulo(x) === normalizarRotulo(ABA_CONTROLE));
  if (!nome) throw new Error(`A planilha não tem a aba ${ABA_CONTROLE}: não parece o Controle de Ofertas`);
  const aba = wb.ler({ [nome]: { linhas: 20000, colunas: 12 } })[nome];
  return lerControleDeAba(aba, nomeArquivo);
}
