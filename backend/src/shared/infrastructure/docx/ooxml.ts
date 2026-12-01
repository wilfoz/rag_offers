// Edição de texto no XML de documentos do Word (word/document.xml) sem perder a formatação. O Word divide o texto
// de um parágrafo em vários trechos (runs); a busca é feita no texto do parágrafo inteiro e a troca reescreve só
// os trechos atingidos, mantendo a formatação do trecho onde o texto começa. Funções puras sobre strings.

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const encode = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Run { start: number; end: number; xml: string; rPr: string; text: string; simple: boolean; offset: number }

/** Trechos de um parágrafo com o texto e a posição no texto do parágrafo. */
function runs(p: string): Run[] {
  const out: Run[] = [];
  let offset = 0;
  for (const m of p.matchAll(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g)) {
    const xml = m[0];
    const rPr = /<w:rPr>[\s\S]*?<\/w:rPr>|<w:rPr\/>/.exec(xml)?.[0] ?? '';
    const text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((t) => decode(t[1])).join('');
    // Trecho só de texto: propriedades, textos e marcas sem conteúdo; tabulações, quebras e campos não são reescritos.
    const rest = xml.replace(/^<w:r\b[^>]*>|<\/w:r>$/g, '').replace(rPr, '').replace(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:t\/>|<w:lastRenderedPageBreak\/>/g, '');
    out.push({ start: m.index!, end: m.index! + xml.length, xml, rPr, text, simple: rest.trim() === '', offset });
    offset += text.length;
  }
  return out;
}

/** Texto do parágrafo (só os trechos). */
export function paragraphText(p: string): string {
  return runs(p).map((r) => r.text).join('');
}

const withHighlight = (rPr: string) => {
  if (!rPr) return '<w:rPr><w:highlight w:val="yellow"/></w:rPr>';
  if (rPr === '<w:rPr/>') return '<w:rPr><w:highlight w:val="yellow"/></w:rPr>';
  return rPr.replace(/<w:highlight [^>]*\/>/, '').replace('</w:rPr>', '<w:highlight w:val="yellow"/></w:rPr>');
};

/** Trecho com o texto; linhas do valor viram quebras de linha. */
function run(rPr: string, text: string): string {
  if (!text) return '';
  const body = text.split('\n').map((t) => `<w:t xml:space="preserve">${encode(t)}</w:t>`).join('<w:br/>');
  return `<w:r>${rPr}${body}</w:r>`;
}

export interface Replacement { value: string; highlight?: boolean }

/**
 * Troca a primeira ocorrência de `find` no texto do parágrafo. Devolve o parágrafo novo, ou null quando o texto não
 * está no parágrafo ou atravessa um trecho que não é só texto (tabulação, campo, imagem).
 */
export function replaceInParagraph(p: string, find: string | RegExp, rep: Replacement | ((match: string) => Replacement)): string | null {
  const rs = runs(p);
  const text = rs.map((r) => r.text).join('');
  let s: number, len: number, matched: string;
  if (typeof find === 'string') { s = text.indexOf(find); len = find.length; matched = find; }
  else { const m = new RegExp(find.source, find.flags.replace('g', '')).exec(text); s = m ? m.index : -1; len = m ? m[0].length : 0; matched = m?.[0] ?? ''; }
  if (s < 0 || !len) return null;
  const e = s + len;
  const hit = rs.filter((r) => r.offset < e && r.offset + r.text.length > s);
  if (!hit.length || hit.some((r) => !r.simple)) return null;
  const first = hit[0], last = hit[hit.length - 1];
  const r = typeof rep === 'function' ? rep(matched) : rep;
  const before = first.text.slice(0, s - first.offset);
  const after = last.text.slice(e - last.offset);
  const xml = run(first.rPr, before) + run(r.highlight ? withHighlight(first.rPr) : first.rPr, r.value) + run(last.rPr, after);
  return p.slice(0, first.start) + xml + p.slice(last.end);
}

/** Troca todas as ocorrências (cada troca é refeita sobre o parágrafo já alterado). */
export function replaceAllInParagraph(p: string, find: string | RegExp, rep: Replacement | ((match: string) => Replacement)): { xml: string; count: number } {
  let xml = p, count = 0;
  for (let i = 0; i < 200; i++) {
    const next = replaceInParagraph(xml, find, rep);
    if (next === null) break;
    xml = next; count++;
    // Valor que contém o próprio texto procurado: uma troca só.
    const value = typeof rep === 'function' ? null : rep.value;
    if (value !== null && (typeof find === 'string' ? value.includes(find) : new RegExp(find.source, find.flags.replace('g', '')).test(value))) break;
  }
  return { xml, count };
}

/** Texto de um parágrafo vazio: acrescenta um trecho com o texto, com as propriedades de trecho do parágrafo. */
export function setEmptyParagraphText(p: string, text: string): string {
  const pRunProps = /<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)[\s\S]*?<\/w:pPr>/.exec(p)?.[1] ?? '';
  return p.replace(/<\/w:p>$/, `${run(pRunProps, text)}</w:p>`);
}

/** Aplica uma função a cada parágrafo do XML (inclusive os de tabelas). */
export function mapParagraphs(xml: string, fn: (p: string, text: string) => string): string {
  return xml.replace(/<w:p\b(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g, (p) => (p.endsWith('/>') ? p : fn(p, paragraphText(p))));
}

/** Textos de todos os parágrafos. */
export function allParagraphTexts(xml: string): string[] {
  const out: string[] = [];
  mapParagraphs(xml, (p, t) => { out.push(t); return p; });
  return out;
}

/** Blocos de elemento balanceados (`<w:tbl>…</w:tbl>`, `<w:tr>…</w:tr>`), com tabelas aninhadas. */
export function elements(xml: string, tag: 'w:tbl' | 'w:tr' | 'w:tc'): { start: number; end: number; xml: string }[] {
  const out: { start: number; end: number; xml: string }[] = [];
  const open = new RegExp(`<${tag}[ >]`, 'g');
  const close = `</${tag}>`;
  let m: RegExpExecArray | null;
  let from = 0;
  while ((m = open.exec(xml))) {
    if (m.index < from) continue;
    let depth = 1, i = m.index + tag.length + 1;
    while (depth > 0) {
      const nextOpen = xml.slice(i).search(new RegExp(`<${tag}[ >]`));
      const nextClose = xml.indexOf(close, i);
      if (nextClose < 0) return out;
      if (nextOpen >= 0 && i + nextOpen < nextClose) { depth++; i += nextOpen + tag.length + 1; } else { depth--; i = nextClose + close.length; }
    }
    out.push({ start: m.index, end: i, xml: xml.slice(m.index, i) });
    from = i;
    open.lastIndex = i;
  }
  return out;
}
