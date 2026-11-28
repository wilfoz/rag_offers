// Extratores das abas que não cabem nas primitivas do mapa: cronograma (CR{n}), composição das equipes
// (DesEquipos, lida por fluxo), solos (Suelos) e cadeias (Cadenas). As colunas vêm dos parâmetros do mapa.
import { endereco, ehTextoDeErro, normalizarRotulo, numeroColuna, type Celula } from './leitor';
import type { Contexto } from './motor';
import type { AtividadeCronograma, DadoTecnico, Equipe, ItemEquipe, Ocorrencia, Valor } from './modelo';

const col = numeroColuna;
const temLetra = /\p{L}/u;
const ehNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const arred = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/* ---------- CR{n}: cronograma de serviços ---------- */

interface ParamCronograma {
  linhaInicial: number;
  colunas: Record<'equipe' | 'secao' | 'nome' | 'inicio' | 'fim' | 'unidade' | 'quantidade' | 'duracao' | 'custoUnitario', string>;
  prefixoCustoUnitario: string;
  ignorarSecoes?: string[];
}

/**
 * Atividades: linha com nome (C), unidade (G), quantidade (J) e custo unitário "BRL/…" (N). Cada linha de equipe
 * (A = número do equipamento) traz na linha seguinte o início (F), o fim (G) e a duração (L); sem duração, a equipe
 * não está alocada. Atividade sem equipe alocada fica sem meses de início e de fim.
 */
export function extrairCronograma(ctx: Contexto, p: ParamCronograma): AtividadeCronograma[] {
  const k = Object.fromEntries(Object.entries(p.colunas).map(([n, l]) => [n, col(l)])) as Record<keyof ParamCronograma['colunas'], number>;
  const ign = (p.ignorarSecoes ?? []).map(normalizarRotulo);
  const out: AtividadeCronograma[] = [];
  let sec = '', grp = '', sub = '';
  let atual: (AtividadeCronograma & { equipesDe?: number; equipesAte?: number }) | null = null;
  const fechar = () => {
    if (atual?.equipesDe != null) atual.origem.equipes = ctx.intervalo(atual.equipesDe, k.equipe, atual.equipesAte!, k.equipe);
    if (atual) { delete atual.equipesDe; delete atual.equipesAte; }
  };
  const a = ctx.aba;
  for (let r = p.linhaInicial; r <= a.maxLinha; r++) {
    const A = a.valor(r, k.equipe), B = a.valor(r, k.secao), C = a.valor(r, k.nome);
    const G = a.valor(r, k.unidade), J = a.valor(r, k.quantidade), N = a.valor(r, k.custoUnitario), F = a.valor(r, k.inicio);
    if (typeof B === 'string' && temLetra.test(B) && !ehTextoDeErro(B) && !ign.some((x) => normalizarRotulo(B).startsWith(x))) {
      fechar(); sec = B.replace(/\s+/g, ' ').trim().toUpperCase(); grp = ''; sub = ''; atual = null;
      continue;
    }
    if (typeof C !== 'string' || !temLetra.test(C) || ehTextoDeErro(C)) continue;
    const c = C.replace(/\s+/g, ' ').trim();
    const vazia = A == null && G == null && J == null && F == null && N == null;
    if (vazia && /^\p{L}/u.test(c)) {
      fechar();
      if (c === c.toUpperCase()) { grp = c; sub = ''; } else sub = c;
      atual = null;
      continue;
    }
    if (ehNum(A)) {
      if (!atual) continue;
      const ini = a.numero(r + 1, k.inicio), fim = a.numero(r + 1, k.fim), dur = a.numero(r + 1, k.duracao);
      if (ini == null || fim == null || !dur || dur <= 0 || fim < ini) continue;
      atual.equipes++;
      atual.equipesDe ??= r; atual.equipesAte = r;
      if (atual.mes_inicio == null || ini < atual.mes_inicio) { atual.mes_inicio = ini; atual.origem.mes_inicio = ctx.ref(r + 1, k.inicio); }
      if (atual.mes_fim == null || fim > atual.mes_fim) { atual.mes_fim = fim; atual.origem.mes_fim = ctx.ref(r + 1, k.fim); }
      continue;
    }
    if (A == null && /^\p{L}/u.test(c) && typeof N === 'string' && N.trim().toUpperCase().startsWith(p.prefixoCustoUnitario.toUpperCase())
      && ehNum(J) && J > 0 && typeof G === 'string') {
      fechar();
      atual = {
        aba: ctx.oficial, linha: ctx.linha!, ordem: out.length, secao: sec, grupo: grp, subgrupo: sub, nome: c, unidade: G.trim(),
        quantidade: arred(J), equipes: 0, mes_inicio: null, mes_fim: null,
        origem: { nome: ctx.ref(r, k.nome), unidade: ctx.ref(r, k.unidade), quantidade: ctx.ref(r, k.quantidade) },
      };
      out.push(atual);
    }
  }
  fechar();
  return out;
}

/* ---------- DesEquipos: composição das equipes, por fluxo ---------- */

interface ParamEquipes {
  colunaMarcador: string;
  colunaValorMarcador: string;
  colunaDescricao: string;
  marcadorEquipe: string;
  marcadorDescricao: string;
  secoes: Record<string, ItemEquipe['tipo']>;
  colunas: Record<ItemEquipe['tipo'], Record<string, string>>;
  textos?: string[];
}

/** Consome as linhas da aba uma a uma (leitura por fluxo) e monta as equipes. */
export function leitorEquipes(nomeAba: string, p: ParamEquipes, ocorrencias: Ocorrencia[]) {
  const cm = col(p.colunaMarcador), cv = col(p.colunaValorMarcador), cd = col(p.colunaDescricao);
  const secoes = Object.entries(p.secoes).map(([rot, tipo]) => [normalizarRotulo(rot), tipo] as const);
  const colunas = Object.fromEntries(Object.entries(p.colunas).map(([t, cs]) => [t, Object.entries(cs).map(([n, l]) => [n, col(l)] as const)])) as Record<ItemEquipe['tipo'], (readonly [string, number])[]>;
  const textos = new Set(p.textos ?? []);
  const marcEquipe = normalizarRotulo(p.marcadorEquipe), marcDesc = normalizarRotulo(p.marcadorDescricao);
  const equipes: Equipe[] = [];
  let atual: Equipe | null = null;
  let secao: ItemEquipe['tipo'] | null = null;
  const ref = (r: number, c: number) => `${nomeAba}!${endereco(r, c)}`;
  const texto = (x: Celula | undefined) => (x && typeof x.v === 'string' && !x.erro ? x.v.replace(/\s+/g, ' ').trim() : '');

  return {
    linha(r: number, celulas: Celula[]): void {
      const m = new Map(celulas.map((x) => [x.c, x]));
      const marc = normalizarRotulo(texto(m.get(cm)));
      if (marc === marcEquipe && ehNum(m.get(cv)?.v)) {
        atual = { numero: m.get(cv)!.v as number, descricao: '', pessoas: 0, cargos: 0, origem: { numero: ref(r, cv) }, itens: [] };
        equipes.push(atual); secao = null;
        return;
      }
      if (!atual) return;
      if (marc.startsWith(marcDesc)) { atual.descricao = texto(m.get(cd)); atual.origem.descricao = ref(r, cd); return; }
      const s = secoes.find(([rot]) => marc === rot);
      if (s) { secao = s[1]; return; }
      if (!secao) return;
      const cod = m.get(col(p.colunas[secao].codigo ?? p.colunaValorMarcador));
      const nome = texto(m.get(col(p.colunas[secao].nome ?? p.colunaDescricao)));
      if (!cod || !ehNum(cod.v) || !nome) return;
      const item: ItemEquipe = { tipo: secao, ordem: atual.itens.length, codigo: cod.v, nome, quantidade: null, valores: {}, origem: {} };
      const erros: Record<string, string> = {};
      for (const [campo, c] of colunas[secao]) {
        if (campo === 'codigo' || campo === 'nome') { item.origem[campo] = ref(r, c); continue; }
        const x = m.get(c);
        if (!x) continue;
        let v: Valor;
        if (x.erro) {
          v = null; erros[campo] = x.erro;
          ocorrencias.push({ tipo: 'erro_formula', aba: nomeAba, celula: endereco(r, c), detalhe: `${x.erro} gravado como indisponível`, encontrado: x.erro });
        } else if (textos.has(campo)) v = typeof x.v === 'string' ? x.v.trim() : String(x.v);
        else v = ehNum(x.v) ? x.v : null;
        if (campo === 'quantidade') item.quantidade = typeof v === 'number' ? v : null;
        item.valores[campo] = v; item.origem[campo] = ref(r, c);
      }
      if (Object.keys(erros).length) item.erros = erros;
      atual.itens.push(item);
      if (secao === 'mao_de_obra') { atual.cargos++; atual.pessoas += item.quantidade ?? 0; }
    },
    resultado(): Equipe[] { return equipes; },
  };
}

/* ---------- Suelos: torres por solo, fundação e estrutura ---------- */

interface ParamSolos {
  rotuloAncora: string; colunaAncora: string; colunaTotal: string; colunaLinha: string; rotuloCabecalho: string;
  colunas: Record<'solo' | 'fundacao' | 'estrutura' | 'percentual' | 'torres', string>;
}

/** Blocos ancorados em "Numero total de torres"; o número da linha está na coluna C logo acima. */
export function extrairSolos(ctx: Contexto, p: ParamSolos, linhasValidas: Set<number>): DadoTecnico[] {
  const a = ctx.aba;
  const ca = col(p.colunaAncora), cl = col(p.colunaLinha), ct = col(p.colunaTotal);
  const k = Object.fromEntries(Object.entries(p.colunas).map(([n, l]) => [n, col(l)])) as Record<keyof ParamSolos['colunas'], number>;
  const alvo = normalizarRotulo(p.rotuloAncora);
  const ancoras = a.linhas().filter((r) => normalizarRotulo(a.texto(r, ca)).startsWith(alvo));
  const out: DadoTecnico[] = [];
  const dado = (linha: number, chave: string, lido: { valor: Valor; origem: string; erro?: string }): DadoTecnico =>
    ({ aba: ctx.oficial, linha, grupo: 'solos', chave, valor: lido.valor, origem: lido.origem, ...(lido.erro ? { erro: lido.erro } : {}) });
  ancoras.forEach((r0, i) => {
    const fim = ancoras[i + 1] ?? r0 + 400;
    let linha = i + 1;
    for (let r = r0 - 1; r >= r0 - 4; r--) { const v = a.numero(r, cl); if (v != null && Number.isInteger(v)) { linha = v; break; } }
    if (!linhasValidas.has(linha)) return;
    out.push(dado(linha, 'total_torres', ctx.ler(r0, ct)));
    let cab = -1;
    for (let r = r0; r < Math.min(fim, r0 + 10); r++) if (normalizarRotulo(a.texto(r, k.solo)) === normalizarRotulo(p.rotuloCabecalho)) { cab = r; break; }
    if (cab < 0) { ctx.ocorrencia({ tipo: 'rotulo_ausente', detalhe: `Cabeçalho "${p.rotuloCabecalho}" do bloco da linha ${linha} não encontrado` }); return; }
    let n = 0;
    for (let r = cab + 1; r < fim; r++) {
      const solo = a.texto(r, k.solo);
      if (!solo) { if (a.valor(r, k.percentual) === 1) break; continue; }
      const torres = ctx.ler(r, k.torres);
      if (typeof torres.valor !== 'number' || torres.valor <= 0) { if (torres.erro) out.push(dado(linha, `${n}|torres`, torres)); continue; }
      const pre = `item ${++n}`;
      out.push(dado(linha, `${pre}|solo`, ctx.ler(r, k.solo, 'texto')));
      out.push(dado(linha, `${pre}|fundacao`, ctx.ler(r, k.fundacao, 'texto')));
      out.push(dado(linha, `${pre}|estrutura`, ctx.ler(r, k.estrutura, 'texto')));
      out.push(dado(linha, `${pre}|percentual`, ctx.ler(r, k.percentual)));
      out.push(dado(linha, `${pre}|torres`, torres));
    }
  });
  return out;
}

/* ---------- Cadenas: cadeias e isoladores ---------- */

interface ParamCadeias {
  colunaLinha: string; colunaNome: string; rotuloCabecalho: string; colunaCabecalho: string;
  colunasCondutor: { de: string; ate: string };
  descritores: Record<string, string>;
  colunaTorre: string; colunaTipoTorre: string; colunaQuantidadeTorres: string;
}

/**
 * Bloco por linha (número na coluna B e nome na C). No cabeçalho "Cadena", os tipos de cadeia do condutor;
 * abaixo, os descritores (condutor, número e tipo de isolador) e, por tipo de torre, a quantidade de torres e
 * de cadeias por torre. A quantidade total de cada cadeia é a soma de torres × cadeias por torre.
 */
export function extrairCadeias(ctx: Contexto, p: ParamCadeias, linhasValidas: Set<number>): DadoTecnico[] {
  const a = ctx.aba;
  const cl = col(p.colunaLinha), cn = col(p.colunaNome), cc = col(p.colunaCabecalho);
  const c0 = col(p.colunasCondutor.de), c1 = col(p.colunasCondutor.ate);
  const ct = col(p.colunaTorre), ctt = col(p.colunaTipoTorre), cq = col(p.colunaQuantidadeTorres);
  const blocos = a.linhas().filter((r) => { const v = a.numero(r, cl); return v != null && Number.isInteger(v) && v >= 1 && v <= 10 && !!a.texto(r, cn); });
  const out: DadoTecnico[] = [];
  const dado = (linha: number, chave: string, valor: Valor, origem: string, erro?: string, unidade?: string): DadoTecnico =>
    ({ aba: ctx.oficial, linha, grupo: 'cadeias', chave, valor, origem, ...(erro ? { erro } : {}), ...(unidade ? { unidade } : {}) });
  blocos.forEach((r0, i) => {
    const linha = a.numero(r0, cl)!;
    if (!linhasValidas.has(linha)) return;
    const fim = blocos[i + 1] ?? a.maxLinha + 1;
    let cab = -1;
    for (let r = r0; r < Math.min(fim, r0 + 15); r++) if (normalizarRotulo(a.texto(r, cc)) === normalizarRotulo(p.rotuloCabecalho)) { cab = r; break; }
    if (cab < 0) return;
    const tipos: { c: number; nome: string }[] = [];
    for (let c = c0; c <= c1; c++) { const t = a.texto(cab, c); if (t) tipos.push({ c, nome: t }); }
    let ultimaDescr = cab;
    for (const [chave, rot] of Object.entries(p.descritores)) {
      let rr = -1;
      for (let r = cab; r < Math.min(fim, cab + 10); r++) if (normalizarRotulo(a.texto(r, cc)) === normalizarRotulo(rot)) { rr = r; break; }
      if (rr < 0) continue;
      ultimaDescr = Math.max(ultimaDescr, rr);
      for (const t of tipos) {
        const x = ctx.ler(rr, t.c, chave.startsWith('numero') ? 'numero' : 'texto');
        if (!x.vazio) out.push(dado(linha, `cadeia|${t.nome}|${chave}`, x.valor, x.origem, x.erro));
      }
    }
    const totais = new Map<string, { soma: number; de: number; ate: number; c: number }>();
    for (let r = ultimaDescr + 1; r < fim; r++) {
      const torre = a.texto(r, ct);
      const qtd = ctx.ler(r, cq);
      if (!torre || typeof qtd.valor !== 'number') continue;
      out.push(dado(linha, `torre|${torre}|quantidade`, qtd.valor, qtd.origem));
      const tipoTorre = ctx.ler(r, ctt, 'texto');
      if (!tipoTorre.vazio) out.push(dado(linha, `torre|${torre}|tipo`, tipoTorre.valor, tipoTorre.origem));
      for (const t of tipos) {
        const x = ctx.ler(r, t.c);
        if (x.vazio) continue;
        out.push(dado(linha, `torre|${torre}|${t.nome}`, x.valor, x.origem, x.erro, 'cadeias por torre'));
        if (typeof x.valor === 'number') {
          const s = totais.get(t.nome) ?? { soma: 0, de: r, ate: r, c: t.c };
          s.soma += x.valor * qtd.valor; s.ate = r;
          totais.set(t.nome, s);
        }
      }
    }
    for (const [nome, s] of totais) {
      out.push(dado(linha, `cadeia|${nome}|quantidade_total`, arred(s.soma), `${ctx.intervalo(s.de, cq, s.ate, cq)} × ${ctx.intervalo(s.de, s.c, s.ate, s.c).split('!')[1]}`, undefined, 'cadeias'));
    }
  });
  return out;
}
