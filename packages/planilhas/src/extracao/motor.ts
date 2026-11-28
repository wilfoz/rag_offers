// Primitivas que aplicam o mapa a uma aba (tarefa 2.3 e 2.4): busca por rótulo com verificação do endereço
// esperado, leitura de valores com origem e registro de erros de fórmula sem convertê-los em zero.
import { Aba, endereco, lerEndereco, normalizarRotulo, numeroColuna, type Celula } from './leitor';
import type { Ancora, Categoria, DefCampo, DefMatriz, DefMeses, DefSerieMensal, DefTabela, DefTabelaPorLinha, TipoValor } from './mapa';
import type { Indicador, ItemTabela, Ocorrencia, SerieHistograma, Valor, ValorMensal } from './modelo';

/** Data do Excel (número de série) em ISO; null fora da faixa de datas plausíveis. */
export const serialParaData = (v: unknown): string | null => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 20000 || v > 80000) return null;
  return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
};

/** Contexto de uma aba em extração: a aba lida, o nome oficial e o registro de ocorrências. */
export class Contexto {
  private readonly errosVistos = new Set<string>();

  constructor(
    readonly aba: Aba,
    /** Nome oficial (lista do levantamento; série já com o número). */
    readonly oficial: string,
    readonly categoria: Categoria,
    readonly linha: number | null,
    readonly ocorrencias: Ocorrencia[],
  ) {}

  get real(): string { return this.aba.nome; }
  ref(r: number, c: number): string { return `${this.real}!${endereco(r, c)}`; }
  intervalo(r0: number, c0: number, r1: number, c1: number): string { return `${this.real}!${endereco(r0, c0)}:${endereco(r1, c1)}`; }

  ocorrencia(o: Omit<Ocorrencia, 'aba'>): void { this.ocorrencias.push({ aba: this.real, ...o }); }

  /** Lê uma célula mapeada. Erro de fórmula: valor nulo, erro registrado (uma vez por célula). */
  ler(r: number, c: number, tipo: TipoValor = 'numero'): { valor: Valor; origem: string; erro?: string; vazio: boolean } {
    const x = this.aba.celula(r, c);
    const origem = this.ref(r, c);
    if (!x) return { valor: null, origem, vazio: true };
    if (x.erro) {
      if (!this.errosVistos.has(origem)) {
        this.errosVistos.add(origem);
        this.ocorrencia({ tipo: 'erro_formula', celula: endereco(r, c), detalhe: `${x.erro} gravado como indisponível`, encontrado: x.erro });
      }
      return { valor: null, origem, erro: x.erro, vazio: false };
    }
    if (tipo === 'texto') return { valor: typeof x.v === 'string' ? x.v.replace(/\s+/g, ' ').trim() : String(x.v), origem, vazio: false };
    if (tipo === 'data') return { valor: serialParaData(x.v) ?? (typeof x.v === 'string' ? x.v.trim() : null), origem, vazio: false };
    if (typeof x.v === 'number' && Number.isFinite(x.v)) return { valor: x.v, origem, vazio: false };
    if (typeof x.v === 'boolean') return { valor: x.v ? 1 : 0, origem, vazio: false };
    // Texto onde se esperava número: guarda o texto (por exemplo "Suministra cliente"), sem convertê-lo.
    const t = String(x.v).replace(/\s+/g, ' ').trim();
    return { valor: t || null, origem, vazio: !t };
  }

  /**
   * Localiza a âncora pelo rótulo. Quando o mapa traz o endereço esperado e o rótulo está em outro lugar,
   * registra a diferença e segue com a posição encontrada. Rótulo ausente: registra e devolve null.
   */
  localizar(a: Ancora, op: { deLinha?: number; ateLinha?: number; registrarAusencia?: boolean; contexto?: string } = {}): { r: number; c: number; celula: Celula } | null {
    let deLinha = op.deLinha;
    if (a.apos) {
      const ap = this.aba.procurar(a.apos.rotulo, { coluna: a.apos.coluna ? numeroColuna(a.apos.coluna) : undefined, exato: a.apos.exato });
      if (ap) deLinha = Math.max(deLinha ?? 0, ap.r);
    }
    const x = this.aba.procurar(a.rotulo, { coluna: a.coluna ? numeroColuna(a.coluna) : undefined, exato: a.exato, deLinha, ateLinha: op.ateLinha });
    const rot = Array.isArray(a.rotulo) ? a.rotulo[0] : a.rotulo;
    if (!x) {
      if (op.registrarAusencia !== false) {
        this.ocorrencia({ tipo: 'rotulo_ausente', detalhe: `Rótulo "${rot}" não encontrado${op.contexto ? ` (${op.contexto})` : ''}`, esperado: a.endereco });
      }
      return null;
    }
    if (a.endereco) {
      const e = lerEndereco(a.endereco);
      if (e.r !== x.r || e.c !== x.c) {
        this.ocorrencia({
          tipo: 'posicao_divergente', celula: endereco(x.r, x.c),
          detalhe: `Rótulo "${rot}" em ${endereco(x.r, x.c)}, esperado em ${a.endereco}; valor lido pela posição do rótulo`,
          esperado: a.endereco, encontrado: endereco(x.r, x.c),
        });
      }
    }
    return { r: x.r + (a.deslocamento ?? 0), c: x.c, celula: x };
  }

  indicador(chave: string, grupo: string, lido: { valor: Valor; origem: string | null; erro?: string }, unidade?: string, linha: number | null = this.linha): Indicador {
    return { categoria: this.categoria, aba: this.oficial, linha, grupo, chave, valor: lido.valor, origem: lido.origem, ...(unidade ? { unidade } : {}), ...(lido.erro ? { erro: lido.erro } : {}) };
  }
}

const col = (l: string) => numeroColuna(l);
const ehInteiro = (v: unknown, min = 1, max = 99): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/* ---------- campos ---------- */

export function lerCampos(ctx: Contexto, campos: DefCampo[]): Indicador[] {
  const out: Indicador[] = [];
  for (const d of campos) {
    const p = ctx.localizar(d, { contexto: d.chave });
    if (!p) { out.push(ctx.indicador(d.chave, 'campos', { valor: null, origem: null }, d.unidade)); continue; }
    let lido: { valor: Valor; origem: string | null; erro?: string } | null = null;
    if (d.valor) lido = ctx.ler(p.r, col(d.valor), d.tipo);
    else {
      // Primeiro valor à direita do rótulo.
      for (let c = p.c + 1; c <= p.c + 20; c++) {
        const x = ctx.ler(p.r, c, d.tipo);
        if (!x.vazio) { lido = x; break; }
      }
      lido ??= { valor: null, origem: ctx.ref(p.r, p.c + 1) };
    }
    out.push(ctx.indicador(d.chave, 'campos', lido, d.unidade));
  }
  return out;
}

/* ---------- meses ---------- */

export interface CabecalhoMeses { colunas: number[]; numeros: (number | null)[]; datas: (string | null)[] }

/** Colunas de meses: a partir da coluna inicial, enquanto a linha de datas tiver data (ou a de números, número). */
export function lerCabecalhoMeses(ctx: Contexto, d: DefMeses): CabecalhoMeses | null {
  const pd = ctx.localizar(d.datas, { contexto: 'linha de datas dos meses' });
  if (!pd) return null;
  const pn = d.numeros ? ctx.localizar(d.numeros, { registrarAusencia: false }) : null;
  const c0 = col(d.colunaInicial);
  const max = d.maxMeses ?? 120;
  const out: CabecalhoMeses = { colunas: [], numeros: [], datas: [] };
  for (let i = 0; i < max; i++) {
    const c = c0 + i;
    const data = serialParaData(ctx.aba.valor(pd.r, c));
    const num = pn ? ctx.aba.numero(pn.r, c) : null;
    if (!data && num == null) break;
    out.colunas.push(c); out.datas.push(data); out.numeros.push(num ?? i + 1);
  }
  return out.colunas.length ? out : null;
}

function lerMeses(ctx: Contexto, r: number, cab: CabecalhoMeses): { meses: ValorMensal[]; origem: string } {
  const meses = cab.colunas.map((c, i): ValorMensal => {
    const x = ctx.aba.celula(r, c);
    const base = { numero: cab.numeros[i], data: cab.datas[i] };
    if (!x) return { ...base, valor: null };
    if (x.erro) { ctx.ler(r, c); return { ...base, valor: null, erro: x.erro }; }
    return { ...base, valor: typeof x.v === 'number' && Number.isFinite(x.v) ? x.v : null };
  });
  return { meses, origem: ctx.intervalo(r, cab.colunas[0], r, cab.colunas[cab.colunas.length - 1]) };
}

/* ---------- tabelas ---------- */

const comeca = (t: string, prefixos: string[] | undefined) => !!prefixos?.some((p) => normalizarRotulo(t).startsWith(normalizarRotulo(p)));

/** Profundidade do código hierárquico: "COD" ou "4" → 1; "6.1." → 2; "6.1.1." → 3. */
const profundidade = (cod: string): number => {
  const partes = cod.match(/\d+/g);
  return partes && cod.includes('.') ? partes.length : 1;
};

export function lerTabela(ctx: Contexto, d: DefTabela): ItemTabela[] {
  const ini = ctx.localizar(d.inicio, { contexto: `início da tabela ${d.chave}` });
  if (!ini) return [];
  let fimR = d.maxLinhas ? ini.r + d.maxLinhas - 1 : ctx.aba.maxLinha;
  if (d.fim) {
    const f = ctx.localizar(d.fim, { deLinha: ini.r + 1, contexto: `fim da tabela ${d.chave}` });
    if (f) fimR = f.r;
  }
  const rotCols = (Array.isArray(d.colunaRotulo) ? d.colunaRotulo : [d.colunaRotulo]).map(col);
  const secCol = d.secoes ? col(d.secoes.coluna) : null;
  const secRotulos = d.secoes?.rotulos?.map(normalizarRotulo);
  const textos = new Set(d.textos ?? []);
  const cab = d.meses ? lerCabecalhoMeses(ctx, d.meses) : null;
  const grpVazia = d.grupos ? col(d.grupos.colunaVazia) : null;
  const grpCod = d.grupos?.colunaCodigo ? col(d.grupos.colunaCodigo) : null;
  const nivel1 = new Set((d.grupos?.codigosNivel1 ?? []).map(normalizarRotulo));
  const cabecalhoNaColunaDoRotulo = !!d.inicio.coluna && rotCols.includes(col(d.inicio.coluna));
  let secao: string | null = null;
  let grupo: string | null = null;
  let pilha: { prof: number; nome: string }[] = [];
  const out: ItemTabela[] = [];
  let ordem = 0;
  for (let r = ini.r; r <= fimR; r++) {
    let abriuSecao = false;
    if (secCol != null) {
      const s = ctx.aba.texto(r, secCol);
      if (s && (!secRotulos || secRotulos.includes(normalizarRotulo(s)))) { secao = s; abriuSecao = true; grupo = null; pilha = []; }
    }
    if (r === ini.r && cabecalhoNaColunaDoRotulo) continue; // linha de cabeçalho da tabela
    let nome = '';
    let cNome = 0;
    for (const c of rotCols) { const t = ctx.aba.texto(r, c); if (t) { nome = t; cNome = c; break; } }
    if (!nome) continue;
    const valores: Record<string, Valor> = {};
    const origem: Record<string, string> = { nome: ctx.ref(r, cNome) };
    const erros: Record<string, string> = {};
    let algum = false;
    for (const [campo, letra] of Object.entries(d.colunas)) {
      const texto = textos.has(campo);
      const x = ctx.ler(r, col(letra), texto ? 'texto' : 'numero');
      if (x.vazio) continue;
      valores[campo] = x.valor; origem[campo] = x.origem;
      if (x.erro) erros[campo] = x.erro;
      if (!texto && (typeof x.valor === 'number' || x.erro)) algum = true;
    }
    let meses: ValorMensal[] | undefined;
    let origemMeses: string | undefined;
    if (cab) {
      const m = lerMeses(ctx, r, cab);
      meses = m.meses; origemMeses = m.origem;
      if (m.meses.some((x) => x.valor != null || x.erro)) algum = true;
    }
    const ehSecao = abriuSecao && cNome === secCol;
    // Grupo: a coluna indicada (unidade) está vazia. O código diz o nível.
    const ehGrupo = grpVazia != null && !ehSecao && ctx.aba.celula(r, grpVazia) == null;
    const cod = grpCod != null ? String(ctx.aba.valor(r, grpCod) ?? '').trim() : '';
    let caminho: string | null = pilha.length ? pilha.map((p) => p.nome).join(' / ') : null;
    if (grpVazia != null && !ehSecao) {
      if (ehGrupo && (nivel1.has(normalizarRotulo(cod)) || !cod)) { grupo = nome; pilha = []; caminho = null; }
      else {
        const prof = profundidade(cod);
        pilha = pilha.filter((p) => p.prof < prof);
        caminho = pilha.length ? pilha.map((p) => p.nome).join(' / ') : null;
        if (ehGrupo) pilha.push({ prof, nome });
      }
    }
    if (!algum) continue; // sem valores: só abre seção ou grupo
    let tipo: ItemTabela['tipo'] = 'item';
    if (comeca(nome, d.totais)) tipo = 'total';
    else if (comeca(nome, d.subtotais)) tipo = 'subtotal';
    else if (ehSecao) tipo = 'secao';
    else if (ehGrupo) tipo = 'grupo';
    out.push({
      categoria: ctx.categoria, aba: ctx.oficial, linha: ctx.linha, tabela: d.chave, ordem: ordem++, secao, tipo, nome,
      grupo: tipo === 'grupo' && grupo === nome ? null : grupo, subgrupo: caminho,
      valores, origem, ...(Object.keys(erros).length ? { erros } : {}), ...(meses ? { meses, origemMeses } : {}),
    });
  }
  return out;
}

/* ---------- tabela por linha (uma linha por LT) ---------- */

export interface LinhaTabela { numero: number; r: number; valores: Record<string, Valor>; origem: Record<string, string>; erros: Record<string, string>; unidades: Record<string, string> }

/** Linhas consecutivas numeradas a partir de 1 logo abaixo do cabeçalho; para no primeiro número fora da sequência. */
export function lerTabelaPorLinha(ctx: Contexto, d: DefTabelaPorLinha, linhasValidas?: Set<number>): LinhaTabela[] {
  const cab = ctx.localizar(d.cabecalho, { contexto: d.chave });
  if (!cab) return [];
  const cl = col(d.colunaLinha);
  const textos = new Set(d.textos ?? []);
  // Nomes das colunas nomeadas.
  const nomeadas: { c: number; chave: string; unidade?: string }[] = [];
  for (const n of d.colunasNomeadas ?? []) {
    let grupoAtual = '';
    for (let c = col(n.de); c <= col(n.ate); c++) {
      if (n.linhaGrupo != null) { const g = ctx.aba.texto(cab.r + n.linhaGrupo, c); if (g) grupoAtual = g; }
      const nome = ctx.aba.texto(cab.r + n.linhaNome, c);
      if (!nome) continue;
      nomeadas.push({ c, chave: [n.prefixo, grupoAtual, nome].filter(Boolean).join('|'), unidade: n.unidade });
    }
  }
  const out: LinhaTabela[] = [];
  let esperado = 1;
  for (let r = cab.r + 1; r <= cab.r + 20 && esperado <= 99; r++) {
    const v = ctx.aba.valor(r, cl);
    if (!ehInteiro(v)) { if (out.length || esperado > 1) break; continue; }
    if (v !== esperado) break;
    esperado++;
    if (linhasValidas && !linhasValidas.has(v)) continue;
    const reg: LinhaTabela = { numero: v, r, valores: {}, origem: {}, erros: {}, unidades: {} };
    for (const [campo, letra] of Object.entries(d.colunas ?? {})) {
      const x = ctx.ler(r, col(letra), textos.has(campo) ? 'texto' : 'numero');
      if (x.vazio) continue;
      reg.valores[campo] = x.valor; reg.origem[campo] = x.origem;
      if (x.erro) reg.erros[campo] = x.erro;
    }
    for (const n of nomeadas) {
      const x = ctx.ler(r, n.c);
      if (x.vazio) continue;
      reg.valores[n.chave] = x.valor; reg.origem[n.chave] = x.origem;
      if (x.erro) reg.erros[n.chave] = x.erro;
      if (n.unidade) reg.unidades[n.chave] = n.unidade;
    }
    out.push(reg);
  }
  return out;
}

/* ---------- matriz (colunas por LT ou por item) ---------- */

export interface CelulaMatriz { linha: number | null; coluna: string | null; chave: string; valor: Valor; origem: string; erro?: string }

export function lerMatriz(ctx: Contexto, d: DefMatriz, linhasValidas?: Set<number>): CelulaMatriz[] {
  const cab = ctx.localizar(d.cabecalho, { contexto: d.chave });
  if (!cab) return [];
  const c0 = d.aPartirDaColuna ? col(d.aPartirDaColuna) : cab.c + 1;
  const colunas: { c: number; linha: number | null; nome: string | null }[] = [];
  for (const x of ctx.aba.linha(cab.r)) {
    if (x.c < c0 || x.erro) continue;
    if (d.resumo && x.c === col(d.resumo)) continue;
    if (d.colunas === 'numeroLinha') {
      if (ehInteiro(x.v, 1, 10) && (!linhasValidas || linhasValidas.has(x.v))) colunas.push({ c: x.c, linha: x.v, nome: null });
    } else if (typeof x.v === 'string' && x.v.trim()) colunas.push({ c: x.c, linha: null, nome: x.v.replace(/\s+/g, ' ').trim() });
  }
  if (d.resumo) colunas.push({ c: col(d.resumo), linha: null, nome: null });
  const subs = Object.entries(d.subcolunas ?? { valor: 0 });
  const linhas: { r: number; chave: string }[] = [];
  if (d.rotulos) {
    const cr = d.colunaRotulo ? col(d.colunaRotulo) : undefined;
    for (const rot of d.rotulos) {
      const p = ctx.localizar({ ...rot, coluna: rot.coluna ?? (cr ? d.colunaRotulo : undefined) }, { contexto: `${d.chave}.${rot.chave}` });
      if (p) linhas.push({ r: p.r, chave: rot.chave });
    }
  }
  for (const f of d.fixas ?? []) linhas.push({ r: cab.r + f.deslocamento, chave: f.chave });
  if (d.lista) {
    const ci = col(d.lista.colunaIndice);
    const cr = d.lista.colunaRotulo ? col(d.lista.colunaRotulo) : null;
    for (let r = cab.r + d.lista.deslocamento; r <= ctx.aba.maxLinha; r++) {
      const idx = ctx.aba.numero(r, ci);
      if (idx == null) break;
      linhas.push({ r, chave: cr ? ctx.aba.texto(r, cr) || String(idx) : String(idx) });
    }
  }
  const out: CelulaMatriz[] = [];
  for (const l of linhas) {
    for (const k of colunas) {
      for (const [sub, desl] of subs) {
        const x = ctx.ler(l.r, k.c + desl, d.tipo ?? (sub === 'tipo' ? 'texto' : 'numero'));
        if (x.vazio) continue;
        const chave = [l.chave, k.nome, subs.length > 1 || sub !== 'valor' ? sub : null].filter(Boolean).join('|');
        out.push({ linha: k.linha, coluna: k.nome, chave, valor: x.valor, origem: x.origem, ...(x.erro ? { erro: x.erro } : {}) });
      }
    }
  }
  return out;
}

/* ---------- séries mensais (histograma) ---------- */

export function lerSeriesMensais(ctx: Contexto, d: DefSerieMensal): SerieHistograma[] {
  const cab = lerCabecalhoMeses(ctx, d.meses);
  if (!cab) return [];
  const ct = col(d.colunaTitulo);
  const titulos: { r: number; chave: string; titulo: string }[] = [];
  for (const b of d.blocos) {
    const p = ctx.localizar({ rotulo: b.titulo, coluna: d.colunaTitulo }, { contexto: `bloco ${b.chave}` });
    if (p) titulos.push({ r: p.r, chave: b.chave, titulo: b.titulo });
  }
  titulos.sort((a, b) => a.r - b.r);
  // Fim de cada bloco: o título seguinte (de qualquer bloco "HISTOGRAMA…" da coluna de título).
  const todos = ctx.aba.linhas().filter((r) => normalizarRotulo(ctx.aba.texto(r, ct)).startsWith('HISTOGRAMA'));
  const cr = col(d.colunaRotulo);
  const cc = d.colunaCodigo ? col(d.colunaCodigo) : null;
  const out: SerieHistograma[] = [];
  const intervalos = new Map<string, { de: number; ate: number }>();
  for (const t of titulos) {
    const fim = todos.find((r) => r > t.r) ?? ctx.aba.maxLinha + 1;
    let ordem = 0;
    let de = 0, ate = 0;
    for (let r = t.r + 1; r < fim; r++) {
      const nome = ctx.aba.texto(r, cr);
      if (!nome) continue;
      const m = lerMeses(ctx, r, cab);
      if (!m.meses.some((x) => (x.valor != null && x.valor !== 0) || x.erro)) continue; // função ou equipamento sem uso
      const codigo = cc != null ? ctx.aba.valor(r, cc) : null;
      de ||= r; ate = r;
      out.push({
        aba: ctx.oficial, linha: ctx.linha, bloco: t.chave, ordem: ordem++, codigo: codigo == null ? null : String(codigo), nome, unidade: d.unidade,
        meses: m.meses, origem: m.origem, origemNome: ctx.ref(r, cr),
      });
    }
    if (ordem) intervalos.set(t.chave, { de, ate });
    else if (d.avisarBlocosVazios) {
      ctx.ocorrencia({ tipo: 'aviso', celula: endereco(t.r, ct), detalhe: `Bloco "${t.titulo}" sem quantidades em nenhum mês` });
    }
  }
  if (d.total) {
    const usados = d.total.blocos.some((b) => intervalos.has(b)) ? d.total.blocos : (d.total.alternativa ?? []).filter((b) => intervalos.has(b));
    const series = out.filter((s) => usados.includes(s.bloco));
    if (series.length) {
      const meses: ValorMensal[] = cab.colunas.map((_, i) => {
        const base = { numero: cab.numeros[i], data: cab.datas[i] };
        const erro = series.find((s) => s.meses[i].erro)?.meses[i].erro;
        return erro ? { ...base, valor: null, erro } : { ...base, valor: Math.round(series.reduce((t, s) => t + (s.meses[i].valor ?? 0), 0) * 1000) / 1000 };
      });
      const faixas = usados.map((b) => intervalos.get(b)).filter((x): x is { de: number; ate: number } => !!x);
      const c0 = cab.colunas[0], c1 = cab.colunas[cab.colunas.length - 1];
      out.push({
        aba: ctx.oficial, linha: ctx.linha, bloco: d.total.chave, ordem: 0, codigo: null, nome: d.total.nome, unidade: d.unidade, meses,
        origem: faixas.map((f) => ctx.intervalo(f.de, c0, f.ate, c1)).join(' + '), origemNome: `soma de ${usados.join(' e ')}`,
      });
    }
  }
  return out;
}
