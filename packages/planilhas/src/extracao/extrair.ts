// Extração da planilha de custo "Calculo LT" pelo mapa declarativo (add-cost-workbook-extraction).
// Lê os valores gravados, em modo somente leitura, sem executar macros. As linhas vêm da aba Datos; as séries
// (CR{n}, S{n}, H{n}, Risk{n}, R{n}, D{n}) só são lidas para as linhas existentes. Aba ausente é registrada e a
// extração segue nas demais.
import fs from 'node:fs';
import path from 'node:path';
import { abrirPastaDeTrabalho, normalizarRotulo, numeroColuna, type Aba, type PastaDeTrabalho } from './leitor';
import { ehSerie, nomeSerie, validarMapa, type DefAba, type DefSerieMensal, type MapaExtracao } from './mapa';
import type { DadoTecnico, ExtracaoPlanilha, Indicador, LinhaProjeto, Ocorrencia } from './modelo';
import { Contexto, lerCampos, lerMatriz, lerSeriesMensais, lerTabela, lerTabelaPorLinha } from './motor';
import { extrairCadeias, extrairCronograma, extrairSolos, leitorEquipes } from './extratores';

/** Caminho do mapa versionado no pacote (mapas/calculo-lt.json). */
export const CAMINHO_MAPA = path.resolve(__dirname, '..', '..', 'mapas', 'calculo-lt.json');

export function carregarMapa(caminho = CAMINHO_MAPA): MapaExtracao {
  const m = JSON.parse(fs.readFileSync(caminho, 'utf8')) as MapaExtracao;
  const erros = validarMapa(m);
  if (erros.length) throw new Error(`Mapa de extração inválido (${caminho}): ${erros.join('; ')}`);
  return m;
}

export interface IdentificacaoPasta {
  /** Cliente identificado pelo nome da pasta (null quando a pasta não traz cliente). */
  cliente?: string | null;
  /** Código da oportunidade (por exemplo 2026-050 ou 004-2026). */
  codigo?: string | null;
  categoria?: string | null;
}

export interface OpcoesExtracao {
  mapa?: MapaExtracao;
  /** Identidade da oportunidade pela pasta, para conferir a identificação gravada em Info&Cond. */
  pasta?: IdentificacaoPasta;
}

/** Aba real da planilha para um nome oficial: o próprio nome, um apelido ou a mesma grafia sem acento/caixa. */
function resolverAba(wb: PastaDeTrabalho, nomes: string[]): string | null {
  for (const n of nomes) if (wb.abas.includes(n)) return n;
  const norm = nomes.map(normalizarRotulo);
  return wb.abas.find((a) => norm.includes(normalizarRotulo(a))) ?? null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function extrairPlanilha(origem: string | Uint8Array, op: OpcoesExtracao = {}): ExtracaoPlanilha {
  const inicio = Date.now();
  const mapa = op.mapa ?? carregarMapa();
  const wb = abrirPastaDeTrabalho(origem);
  const ocorrencias: Ocorrencia[] = [];
  const out: ExtracaoPlanilha = {
    mapa: { modelo: mapa.modelo, versao: mapa.versao }, abasNoArquivo: wb.abas.length, modoCalculo: wb.modoCalculo,
    linhas: [], campos: [], itens: [], cronograma: [], histograma: [], equipes: [], dadosTecnicos: [],
    abas: { previstas: [], lidas: [], ausentes: [], porApelido: [] }, ocorrencias, duracaoMs: 0,
  };

  const def = (aba: string) => mapa.abas.find((a) => a.aba === aba);
  /** Resolve o nome real e registra prevista/lida/ausente/apelido. */
  const resolver = (d: DefAba, n: number | null): string | null => {
    const oficial = n == null ? d.aba : nomeSerie(d.aba, n);
    const candidatos = [oficial, ...(d.apelidos ?? []).map((x) => (n == null ? x : nomeSerie(x, n)))];
    out.abas.previstas.push(oficial);
    const real = resolverAba(wb, candidatos);
    if (!real) {
      out.abas.ausentes.push(oficial);
      ocorrencias.push({ tipo: 'aba_ausente', aba: oficial, detalhe: d.obrigatoria ? `Aba obrigatória ${oficial} não encontrada` : `Aba ${oficial} não encontrada; as demais foram extraídas` });
      return null;
    }
    out.abas.lidas.push(oficial);
    if (real !== oficial) {
      out.abas.porApelido.push({ oficial, real });
      ocorrencias.push({ tipo: 'aba_por_apelido', aba: real, detalhe: `Aba ${oficial} reconhecida pelo nome ${real}` });
    }
    return real;
  };

  // 1. Linhas (aba Datos).
  const dDatos = def('Datos');
  if (!dDatos) throw new Error('O mapa não define a aba Datos');
  const realDatos = resolver(dDatos, null);
  if (realDatos) {
    const aba = wb.ler({ [realDatos]: dDatos.limites })[realDatos];
    const ctx = new Contexto(aba, dDatos.aba, dDatos.categoria, null, ocorrencias);
    for (const t of dDatos.tabelasPorLinha ?? []) {
      for (const l of lerTabelaPorLinha(ctx, t)) {
        const v = l.valores;
        const nome = typeof v.nome === 'string' ? v.nome : '';
        const kmCampo = ['extensao_eleita_km', 'extensao_relatorio_km', 'extensao_refinada_km'].find((k) => num(v[k]) != null && num(v[k])! > 0);
        if (l.numero > mapa.maxLinhas || (!nome && !kmCampo)) continue;
        const ufs: LinhaProjeto['ufs'] = [];
        for (const [u, f] of [['uf_1', 'uf_1_fracao'], ['uf_2', 'uf_2_fracao']]) {
          const uf = typeof v[u] === 'string' ? (v[u] as string).trim().toUpperCase() : '';
          if (/^[A-Z]{2}$/.test(uf)) ufs.push({ uf, fracao: num(v[f]) });
        }
        const origemLinha: Record<string, string> = { numero: ctx.ref(l.r, 2), ...l.origem };
        if (kmCampo) origemLinha.extensao_km = l.origem[kmCampo];
        const kmDatos = kmCampo ? num(v[kmCampo]) : null;
        out.linhas.push({ numero: l.numero, tensao_kv: num(v.tensao_kv), nome, extensao_km: kmDatos, extensao_datos_km: kmDatos, fonte_extensao: kmCampo ? 'Datos' : null, ufs, abas: {}, origem: origemLinha });
        if (kmCampo) origemLinha.extensao_datos_km = l.origem[kmCampo];
        for (const [k, x] of Object.entries(l.valores)) out.campos.push({ categoria: 'linhas', aba: dDatos.aba, linha: l.numero, grupo: t.chave, chave: k, valor: x, origem: l.origem[k] ?? null, ...(l.erros[k] ? { erro: l.erros[k] } : {}) });
      }
    }
  }
  const numeros = out.linhas.map((l) => l.numero);
  const validas = new Set(numeros);

  // 2. Demais abas, uma definição por vez (as séries para cada linha existente).
  for (const d of mapa.abas) {
    if (d === dDatos) continue;
    const alvos: (number | null)[] = ehSerie(d.aba) ? numeros : [null];
    const reais = new Map<number | null, string>();
    for (const n of alvos) { const r = resolver(d, n); if (r) reais.set(n, r); }
    if (ehSerie(d.aba)) {
      const serie = d.aba.replace('{n}', '');
      for (const l of out.linhas) l.abas[serie] = reais.get(l.numero) ?? null;
    }
    if (!reais.size) continue;
    if (d.leitura === 'fluxo') {
      for (const [n, real] of reais) extrairPorFluxo(wb, d, real, n);
      continue;
    }
    const lidas = wb.ler(Object.fromEntries([...reais.values()].map((r) => [r, d.limites])));
    for (const [n, real] of reais) {
      const aba = lidas[real];
      if (!aba) continue;
      aplicar(d, aba, n == null ? d.aba : nomeSerie(d.aba, n), n);
    }
  }

  // 3. Extensão oficial: a de R{n} (decisão de 28/11/2026); Datos fica como conferência e alternativa.
  for (const l of out.linhas) {
    const abaR = `R${l.numero}`;
    const r = out.campos.find((c) => c.aba === abaR && c.chave === 'extensao_km');
    if (!r || typeof r.valor !== 'number' || !(r.valor > 0)) {
      if (l.extensao_km != null) ocorrencias.push({ tipo: 'aviso', aba: abaR, detalhe: `${abaR} sem extensão · usada a de Datos` });
      continue;
    }
    const km = (x: number) => x.toFixed(1).replace('.', ',');
    if (l.extensao_datos_km != null && Math.abs(r.valor - l.extensao_datos_km) > 0.01) {
      ocorrencias.push({
        tipo: 'extensao_divergente', aba: abaR, celula: r.origem?.split('!')[1],
        detalhe: `${abaR} traz ${km(r.valor)} km e Datos ${km(l.extensao_datos_km)} km · usada a de ${abaR}`,
        esperado: String(l.extensao_datos_km), encontrado: String(r.valor),
      });
    }
    l.extensao_km = r.valor;
    l.fonte_extensao = abaR;
    if (r.origem) l.origem.extensao_km = r.origem;
  }
  // Identificação de Info&Cond × pasta.
  conferirIdentificacao(out.campos, op.pasta, ocorrencias);
  out.duracaoMs = Date.now() - inicio;
  return out;

  function aplicar(d: DefAba, aba: Aba, oficial: string, n: number | null) {
    const ctx = new Contexto(aba, oficial, d.categoria, n, ocorrencias);
    const engenharia = d.categoria === 'engenharia';
    const destino = (i: Indicador) => {
      if (engenharia) out.dadosTecnicos.push({ aba: i.aba, linha: i.linha, grupo: i.grupo, chave: i.chave, valor: i.valor, origem: i.origem, ...(i.unidade ? { unidade: i.unidade } : {}), ...(i.erro ? { erro: i.erro } : {}) });
      else out.campos.push(i);
    };
    lerCampos(ctx, d.campos ?? []).forEach(destino);
    for (const t of d.tabelas ?? []) out.itens.push(...lerTabela(ctx, t));
    for (const t of d.tabelasPorLinha ?? []) {
      for (const l of lerTabelaPorLinha(ctx, t, validas)) {
        for (const [k, v] of Object.entries(l.valores)) {
          destino({ categoria: d.categoria, aba: oficial, linha: l.numero, grupo: t.chave, chave: k, valor: v, origem: l.origem[k] ?? null, ...(l.unidades[k] ? { unidade: l.unidades[k] } : {}), ...(l.erros[k] ? { erro: l.erros[k] } : {}) });
        }
      }
    }
    for (const m of d.matrizes ?? []) {
      for (const x of lerMatriz(ctx, m, validas)) {
        destino({ categoria: d.categoria, aba: oficial, linha: x.linha, grupo: m.chave, chave: x.chave, valor: x.valor, origem: x.origem, ...(x.erro ? { erro: x.erro } : {}) });
      }
    }
    for (const s of d.seriesMensais ?? []) {
      const series = lerSeriesMensais(ctx, s);
      out.histograma.push(...series);
      if (s.conferirIndiretos && !series.some((x) => x.bloco === s.conferirIndiretos!.bloco)) conferirIndiretos(oficial, s.conferirIndiretos);
    }
    const p = d.parametros as never;
    if (d.extrator === 'cronograma') out.cronograma.push(...extrairCronograma(ctx, p));
    else if (d.extrator === 'solos') out.dadosTecnicos.push(...extrairSolos(ctx, p, validas));
    else if (d.extrator === 'cadeias') out.dadosTecnicos.push(...extrairCadeias(ctx, p, validas));
  }

  /** Bloco de pessoal indireto vazio no histograma: confere a quantidade de cargos da aba Indirectos. */
  function conferirIndiretos(oficial: string, c: NonNullable<DefSerieMensal['conferirIndiretos']>) {
    const real = resolverAba(wb, [c.aba]);
    if (!real) return;
    const aba = wb.ler({ [real]: { linhas: 400, colunas: 20 } })[real];
    const ctx = new Contexto(aba, c.aba, 'histograma', null, []);
    const cab = ctx.localizar(c.cabecalho, { registrarAusencia: false });
    if (!cab) return;
    const cq = numeroColuna(c.colunaQuantidade);
    let soma = 0; let ultima = cab.r;
    for (let r = cab.r + 1; r <= aba.maxLinha; r++) { const q = aba.numero(r, cq); if (q != null && q > 0) { soma += q; ultima = r; } }
    if (soma > 0) {
      ocorrencias.push({
        tipo: 'aviso', aba: oficial,
        detalhe: `Pessoal indireto sem quantidades em ${oficial}, mas a aba ${real} tem cargos com quantidade `
          + `(soma de ${real}!${c.colunaQuantidade}${cab.r + 1}:${c.colunaQuantidade}${ultima}: ${soma}) · provável erro da planilha`,
      });
    }
  }

  function extrairPorFluxo(wbx: PastaDeTrabalho, d: DefAba, real: string, n: number | null) {
    if (d.extrator !== 'equipes') throw new Error(`Leitura por fluxo sem extrator de fluxo: ${d.aba}`);
    const leitor = leitorEquipes(real, d.parametros as never, ocorrencias);
    wbx.lerEmFluxo(real, d.limites.colunas, (r, cs) => { if (r > d.limites.linhas) return false; leitor.linha(r, cs); });
    void n;
    out.equipes.push(...leitor.resultado());
  }
}

/** Compara o cliente (e, nos estudos de leilão, o leilão) de Info&Cond com a identidade da pasta. */
function conferirIdentificacao(campos: Indicador[], pasta: IdentificacaoPasta | undefined, ocorrencias: Ocorrencia[]) {
  if (!pasta) return;
  const info = (k: string) => campos.find((c) => c.aba === 'Info&Cond' && c.chave === k);
  const contem = (a: string, b: string) => { const x = normalizarRotulo(a), y = normalizarRotulo(b); return x.includes(y) || y.includes(x); };
  const cli = info('cliente');
  if (pasta.cliente && cli && typeof cli.valor === 'string' && cli.valor.trim() && !contem(cli.valor, pasta.cliente)) {
    ocorrencias.push({
      tipo: 'identificacao_divergente', aba: 'Info&Cond', celula: cli.origem?.split('!')[1],
      detalhe: `Info&Cond traz o cliente "${cli.valor}" e a pasta "${pasta.cliente}" · mantida a identificação da pasta`,
      esperado: pasta.cliente, encontrado: cli.valor,
    });
  }
  const lei = info('leilao');
  const m = pasta.categoria === 'estudo_leilao' && pasta.codigo ? /^(\d{3})-(\d{4})$/.exec(pasta.codigo) : null;
  if (m && lei && typeof lei.valor === 'string' && lei.valor.trim()) {
    const t = lei.valor;
    if (!(t.includes(m[1]) && t.includes(m[2]))) {
      ocorrencias.push({
        tipo: 'identificacao_divergente', aba: 'Info&Cond', celula: lei.origem?.split('!')[1],
        detalhe: `Info&Cond traz o leilão "${t}" e a pasta ${pasta.codigo} · mantida a identificação da pasta`,
        esperado: pasta.codigo ?? undefined, encontrado: t,
      });
    }
  }
}

/** Dados técnicos de uma linha num mapa chave → valor (atalho para consultas e testes). */
export const dadosDaLinha = (x: ExtracaoPlanilha, aba: string, linha: number | null): Record<string, DadoTecnico> =>
  Object.fromEntries(x.dadosTecnicos.filter((d) => d.aba === aba && d.linha === linha).map((d) => [`${d.grupo}.${d.chave}`, d]));
