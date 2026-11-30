/** Documentos sintéticos para os testes: PDF com texto (WinAnsi), DOCX mínimo, ZIP e KMZ. */
import { strToU8, zipSync } from 'fflate';
import { normalizeVector } from '../../src/modules/model-gateway/application/model-gateway.service.js';
import type { ModelGateway } from '../../src/modules/model-gateway/application/ports.js';
import { verifyAnswer, type Passage } from '../../src/modules/model-gateway/domain/sourced-answer.js';

const pdfEscape = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

/** PDF com uma página por item; cada página é uma lista de linhas (vazia = página digitalizada, sem texto). */
export function buildPdf(pages: string[][]): Uint8Array {
  const objects: string[] = [];
  const n = pages.length;
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${n} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  pages.forEach((lines, i) => {
    const content = lines.length ? `BT /F1 11 Tf 14 TL 60 760 Td ${lines.map((l) => `(${pdfEscape(l)}) Tj T*`).join(' ')} ET` : '';
    objects[pageIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageIds[i] + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`;
    objects[pageIds[i] + 1] = `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`;
  });
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(out, 'latin1');
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** DOCX com títulos (Heading 1) e parágrafos. */
export function buildDocx(blocks: { heading?: string; text?: string }[]): Uint8Array {
  const body = blocks.map((b) => b.heading
    ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEscape(b.heading)}</w:t></w:r></w:p>`
    : `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(b.text ?? '')}</w:t></w:r></w:p>`).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/_rels/document.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    'word/styles.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><w:styles ${W}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`),
    'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`),
  });
}

export const buildZip = (files: Record<string, Uint8Array | string>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));

export const buildKmz = (kml: string) => zipSync({ 'doc.kml': strToU8(kml) });

/** Vetor de "saco de palavras" com hash: textos com as mesmas palavras ficam próximos, sem chamar provedor. */
export function bagOfWords(text: string, dimension = 1536): number[] {
  const v = new Array<number>(dimension).fill(0);
  for (const w of text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z0-9]{3,}/g) ?? []) {
    let h = 2166136261;
    for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i), 16777619);
    v[(h >>> 0) % dimension] += 1;
  }
  return normalizeVector(v);
}

/**
 * Camada de modelos falsa: embeddings por saco de palavras e respostas roteirizadas — `answer` recebe a pergunta e
 * os trechos e devolve a resposta "do modelo", que passa pela mesma conferência de citações da camada real.
 */
export function fakeGateway(
  answer: (question: string, passages: Passage[]) => { found: boolean; answer: string; citations: { passage: number; quote: string }[] },
  tasks: Record<string, (input: { system: string; prompt: string }) => unknown> = {},
) {
  const calls = { embed: 0, answer: 0, classify: 0 };
  let model = 'fake-embedding';
  const gateway: ModelGateway & { calls: typeof calls; setModel(m: string): void } = {
    calls,
    setModel(m) { model = m; },
    async structured<T>(task: string, input: { system: string; prompt: string }) {
      if (tasks[task]) return tasks[task](input) as T;
      calls.classify++;
      if (task === 'classify_document') return { kind: 'internal', subtype: null, reason: 'teste' } as T;
      throw new Error(`tarefa ${task} não roteirizada`);
    },
    async answerWithSources(question, passages) { calls.answer++; return verifyAnswer(answer(question, passages), passages); },
    async translate(text) { return `ES: ${text}`; },
    async embed(texts) { calls.embed++; return { vectors: texts.map((t) => bagOfWords(t)), model, dimension: 1536, tokens: null }; },
    embeddingModel: () => ({ model, dimension: 1536 }),
    status: () => ({ source: 'teste', errors: [], tasks: {} as never, credentials: { anthropic: true, gemini: true } }),
  };
  return gateway;
}
