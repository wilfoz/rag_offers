// Leitor de planilhas para a extração (add-cost-workbook-extraction, tarefas 2.1, 2.2 e 2.4).
// Parte do leitor `xlsxlite` copiado do painel atual (src/lib/xlsxlite.ts, sem alteração) e acrescenta:
// - leitura a partir do caminho, só com abertura para leitura (o arquivo nunca é gravado);
// - o tipo de cada célula, para distinguir erro de fórmula (#REF!, #N/A…) de texto e nunca tratá-lo como zero;
// - leitura por fluxo de uma aba, linha a linha, sem montar o XML inteiro em memória (aba DesEquipos);
// - o modo de cálculo gravado no arquivo, para avisar quando os valores podem estar defasados.
import fs from 'node:fs';
import { Unzip, UnzipInflate, strFromU8, unzipSync } from 'fflate';

export type ValorCelula = string | number | boolean;

export interface Celula {
  r: number;
  c: number;
  /** Valor gravado (o último calculado pelo Excel). Em célula com erro, o texto do erro. */
  v: ValorCelula;
  /** Tipo do erro de fórmula gravado (#REF!, #N/A, #DIV/0!…), quando a célula tem erro. */
  erro?: string;
}

/** Limites da leitura de uma aba em memória. */
export interface Limites { linhas: number; colunas: number }

export const letraColuna = (n: number): string => {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
};
export const numeroColuna = (letras: string): number => {
  let n = 0;
  for (const ch of letras.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
};
/** Endereço no formato do Excel: (42, 4) → "D42". */
export const endereco = (r: number, c: number): string => `${letraColuna(c)}${r}`;
export const lerEndereco = (e: string): { r: number; c: number } => {
  const m = /^([A-Z]+)(\d+)$/i.exec(e.trim());
  if (!m) throw new Error(`Endereço de célula inválido: ${e}`);
  return { r: Number(m[2]), c: numeroColuna(m[1]) };
};

/** Erros de fórmula que o Excel grava como valor (tipo "e"). */
const ERRO_RE = /^#(REF!|N\/A|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|SPILL!|CALC!|GETTING_DATA|FIELD!|BLOCKED!|CONNECT!|BUSY!|UNKNOWN!)$/;
export const ehTextoDeErro = (v: unknown): boolean => typeof v === 'string' && ERRO_RE.test(v.trim());

/** Rótulo normalizado para comparação: sem acentos, maiúsculo, espaços simples. */
export const normalizarRotulo = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (s: string): string =>
  s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
  });

function lerTextosCompartilhados(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    let s = '';
    for (const t of m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) s += t[1];
    out.push(decodificar(s));
  }
  return out;
}

const RE_CELULA = /<c\b r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

/** Células de uma linha (o conteúdo entre <row> e </row>). */
function lerCelulasDaLinha(rn: number, conteudo: string, compartilhados: string[], maxCol: number, out: (c: Celula) => void): void {
  for (const m of conteudo.matchAll(RE_CELULA)) {
    const cn = numeroColuna(m[1]);
    if (cn > maxCol || !m[4]) continue;
    const t = /\bt="(\w+)"/.exec(m[3])?.[1] ?? 'n';
    let v: ValorCelula;
    let erro: string | undefined;
    if (t === 'inlineStr') v = decodificar(/<t[^>]*>([\s\S]*?)<\/t>/.exec(m[4])?.[1] ?? '');
    else {
      const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(m[4]);
      if (!vm) continue;
      const bruto = vm[1];
      if (t === 's') v = compartilhados[Number(bruto)] ?? '';
      else if (t === 'e') { v = decodificar(bruto); erro = String(v); }
      else if (t === 'str') v = decodificar(bruto);
      else if (t === 'b') v = bruto === '1';
      else v = Number(bruto);
    }
    if (v === '' || v == null) continue;
    out(erro ? { r: rn, c: cn, v, erro } : { r: rn, c: cn, v });
  }
}

const RE_LINHA = /<row\b[^>]*\br="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;

/** Uma aba lida em memória, com acesso por posição e busca por rótulo. */
export class Aba {
  private readonly porLinha = new Map<number, Map<number, Celula>>();
  maxLinha = 0;

  constructor(readonly nome: string) {}

  incluir(c: Celula): void {
    let l = this.porLinha.get(c.r);
    if (!l) { l = new Map(); this.porLinha.set(c.r, l); }
    l.set(c.c, c);
    if (c.r > this.maxLinha) this.maxLinha = c.r;
  }

  celula(r: number, c: number): Celula | undefined { return this.porLinha.get(r)?.get(c); }
  valor(r: number, c: number): ValorCelula | undefined { return this.celula(r, c)?.v; }

  /** Texto da célula, sem espaços nas pontas; vazio quando não há texto. */
  texto(r: number, c: number): string {
    const v = this.valor(r, c);
    return typeof v === 'string' && !ehTextoDeErro(v) ? v.replace(/\s+/g, ' ').trim() : '';
  }

  /** Número da célula; null quando vazia, texto ou erro. */
  numero(r: number, c: number): number | null {
    const x = this.celula(r, c);
    return x && !x.erro && typeof x.v === 'number' && Number.isFinite(x.v) ? x.v : null;
  }

  /** Células de uma linha, em ordem de coluna. */
  linha(r: number): Celula[] {
    return [...(this.porLinha.get(r)?.values() ?? [])].sort((a, b) => a.c - b.c);
  }

  /** Números de linha com alguma célula, em ordem. */
  linhas(): number[] { return [...this.porLinha.keys()].sort((a, b) => a - b); }

  /**
   * Primeira célula de texto que começa pelo rótulo (ou é igual a ele, com `exato`), percorrendo as linhas
   * de cima para baixo. Comparação sem acentos, sem diferença de caixa e de espaços.
   */
  procurar(rotulos: string | string[], op: { coluna?: number; deLinha?: number; ateLinha?: number; exato?: boolean } = {}): Celula | null {
    const alvos = (Array.isArray(rotulos) ? rotulos : [rotulos]).map(normalizarRotulo);
    for (const r of this.linhas()) {
      if (op.deLinha != null && r < op.deLinha) continue;
      if (op.ateLinha != null && r > op.ateLinha) break;
      for (const x of this.linha(r)) {
        if (op.coluna != null && x.c !== op.coluna) continue;
        if (typeof x.v !== 'string' || x.erro) continue;
        const t = normalizarRotulo(x.v);
        if (alvos.some((a) => (op.exato ? t === a : t.startsWith(a)))) return x;
      }
    }
    return null;
  }
}

export interface PastaDeTrabalho {
  /** Nomes das abas, na ordem da planilha. */
  readonly abas: string[];
  /** Modo de cálculo gravado (automatic, manual ou autoNoTable); null quando o arquivo não informa. */
  readonly modoCalculo: string | null;
  /** Lê as abas pedidas que existirem; as ausentes não aparecem no resultado. */
  ler(pedido: Record<string, Limites>): Record<string, Aba>;
  /**
   * Lê uma aba por fluxo: entrega cada linha (com as células até `colunas`) sem montar a aba inteira.
   * A função pode devolver `false` para parar a leitura. Devolve falso se a aba não existe.
   */
  lerEmFluxo(nome: string, colunas: number, aoLer: (r: number, celulas: Celula[]) => boolean | void): boolean;
}

class Parada extends Error {}

/** Abre a planilha só para leitura. Aceita o caminho do arquivo ou o conteúdo já lido. */
export function abrirPastaDeTrabalho(origem: string | Uint8Array): PastaDeTrabalho {
  // readFileSync abre o arquivo com a flag "r": nenhuma gravação, nem de data de acesso pelo processo.
  const u8 = typeof origem === 'string' ? new Uint8Array(fs.readFileSync(origem, { flag: 'r' })) : origem;
  let meta: Record<string, Uint8Array>;
  try {
    meta = unzipSync(u8, { filter: (f) => ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].includes(f.name) });
  } catch {
    throw new Error('O arquivo não é uma planilha Excel (.xlsx/.xlsm) válida');
  }
  if (!meta['xl/workbook.xml']) throw new Error('O arquivo não é uma planilha Excel (.xlsx/.xlsm) válida');
  const wb = strFromU8(meta['xl/workbook.xml']);
  const rels = strFromU8(meta['xl/_rels/workbook.xml.rels'] ?? new Uint8Array());
  const alvo: Record<string, string> = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1])?.[1];
    const tg = /\bTarget="([^"]+)"/.exec(m[1])?.[1];
    if (id && tg) alvo[id] = tg;
  }
  const abas: string[] = [];
  const caminho: Record<string, string> = {};
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const nome = decodificar(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '');
    const rid = /\br:id="([^"]*)"/.exec(m[1])?.[1];
    abas.push(nome);
    if (rid && alvo[rid]) caminho[nome] = 'xl/' + alvo[rid].replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const calc = /<calcPr\b([^>]*)\/?>/.exec(wb)?.[1] ?? '';
  const modoCalculo = calc ? (/\bcalcMode="([^"]*)"/.exec(calc)?.[1] ?? 'auto') : null;
  const compartilhados = meta['xl/sharedStrings.xml'] ? lerTextosCompartilhados(strFromU8(meta['xl/sharedStrings.xml'])) : [];

  const ler = (pedido: Record<string, Limites>): Record<string, Aba> => {
    const nomes = Object.keys(pedido).filter((n) => caminho[n]);
    const arquivos = new Set(nomes.map((n) => caminho[n]));
    const xmls = arquivos.size ? unzipSync(u8, { filter: (f) => arquivos.has(f.name) }) : {};
    const out: Record<string, Aba> = {};
    for (const nome of nomes) {
      const dados = xmls[caminho[nome]];
      if (!dados) continue;
      const { linhas, colunas } = pedido[nome];
      const aba = new Aba(nome);
      const xml = strFromU8(dados);
      RE_LINHA.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = RE_LINHA.exec(xml))) {
        const rn = Number(m[1]);
        if (rn > linhas) break;
        if (m[2]) lerCelulasDaLinha(rn, m[2], compartilhados, colunas, (c) => aba.incluir(c));
      }
      out[nome] = aba;
    }
    return out;
  };

  const lerEmFluxo = (nome: string, colunas: number, aoLer: (r: number, celulas: Celula[]) => boolean | void): boolean => {
    const arq = caminho[nome];
    if (!arq) return false;
    let achou = false;
    let resto = '';
    const decod = new TextDecoder('utf-8');
    const consumir = (texto: string, fim: boolean) => {
      resto += texto;
      let ultimo = 0;
      const re = /<row\b[^>]*\br="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(resto))) {
        const celulas: Celula[] = [];
        if (m[2]) lerCelulasDaLinha(Number(m[1]), m[2], compartilhados, colunas, (c) => celulas.push(c));
        ultimo = re.lastIndex;
        if (aoLer(Number(m[1]), celulas) === false) throw new Parada();
      }
      // Guarda só o trecho ainda incompleto (a partir da última linha fechada).
      resto = resto.slice(ultimo);
      if (!fim && resto.length > 1 << 20) {
        const i = resto.lastIndexOf('<row');
        if (i > 0) resto = resto.slice(i);
      }
    };
    const uz = new Unzip();
    uz.register(UnzipInflate);
    let falha: unknown = null;
    uz.onfile = (f) => {
      if (f.name !== arq) return;
      achou = true;
      f.ondata = (err, pedaco, final) => {
        if (falha) return;
        if (err) { falha = err; return; }
        try { consumir(decod.decode(pedaco, { stream: !final }), final); }
        catch (e) { falha = e; }
      };
      f.start();
    };
    // Entrega o arquivo em pedaços: cada pedaço comprimido vira um pedaço de XML de tamanho limitado.
    const PASSO = 1 << 16;
    for (let i = 0; i < u8.length && !falha; i += PASSO) uz.push(u8.subarray(i, Math.min(i + PASSO, u8.length)), i + PASSO >= u8.length);
    if (falha && !(falha instanceof Parada)) throw falha;
    return achou;
  };

  return { abas, modoCalculo, ler, lerEmFluxo };
}
