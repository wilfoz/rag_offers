import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AssemblyField } from '../../../src/modules/proposal-assembly/domain/field-map.js';
import { TEMPLATE_FILES } from '../../../src/modules/proposal-assembly/domain/template-marks.js';
import { DocxPackage } from '../../../src/modules/proposal-assembly/infrastructure/docx-package.js';
import { fillTemplate } from '../../../src/modules/proposal-assembly/infrastructure/fill-docx.js';
import { markTemplate } from '../../../src/modules/proposal-assembly/infrastructure/mark-templates.js';
import { allParagraphTexts, paragraphText, replaceAllInParagraph, replaceInParagraph } from '../../../src/modules/proposal-assembly/infrastructure/ooxml.js';

const P = (runs: string[], props = '<w:rPr><w:b/></w:rPr>') => `<w:p><w:pPr><w:jc w:val="left"/></w:pPr>${runs.map((t) => `<w:r>${props}<w:t xml:space="preserve">${t}</w:t></w:r>`).join('')}</w:p>`;
const TEMPLATES = path.resolve(__dirname, '..', '..', '..', '..', 'templates');
const original = (k: 'PT' | 'PC') => path.join(TEMPLATES, TEMPLATE_FILES[k].original);
const hasTemplates = fs.existsSync(original('PT')) && fs.existsSync(original('PC'));

describe('texto em parágrafos do Word', () => {
  it('troca texto dividido em vários trechos, mantendo a formatação do primeiro', () => {
    const p = P(['Rio de Janeiro, XX de XXXX de 202', '6', ' ']);
    const out = replaceInParagraph(p, /XX de [Xx]+ de 2026/, { value: '{{issue_date_long}}' })!;
    expect(paragraphText(out)).toBe('Rio de Janeiro, {{issue_date_long}} ');
    expect(out).toContain('<w:pPr><w:jc w:val="left"/></w:pPr>');
    expect(out.match(/<w:b\/>/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('pendência destacada e caracteres especiais escapados', () => {
    const out = replaceInParagraph(P(['Valor: {{x}}']), '{{x}}', { value: '[PENDENTE: A & B <c>]', highlight: true })!;
    expect(out).toContain('<w:highlight w:val="yellow"/>');
    expect(out).toContain('A &amp; B &lt;c&gt;');
    expect(paragraphText(out)).toBe('Valor: [PENDENTE: A & B <c>]');
  });

  it('não reescreve trecho que não é só texto (tabulação, campo)', () => {
    const p = '<w:p><w:r><w:t>XX</w:t></w:r><w:r><w:tab/><w:t>XX</w:t></w:r></w:p>';
    expect(replaceInParagraph(p, 'XXXX', { value: 'y' })).toBeNull();
    expect(replaceAllInParagraph(P(['a XX b XX']), 'XX', { value: 'Y' })).toMatchObject({ count: 2 });
  });
});

describe.skipIf(!hasTemplates)('templates da empresa', () => {
  it('cópia marcada: todas as regras aplicadas e nenhum "XXX" restante; o original não muda', () => {
    for (const k of ['PT', 'PC'] as const) {
      const before = fs.readFileSync(original(k));
      const { bytes, report } = markTemplate(new Uint8Array(before), k);
      expect(report.missing).toEqual([]);
      const texts = allParagraphTexts(DocxPackage.open(bytes).read('word/document.xml'));
      expect(texts.filter((t) => /X{3,}|x{4,}/.test(t))).toEqual([]);
      expect(fs.readFileSync(original(k)).equals(before)).toBe(true);
    }
  });

  it('preenchimento: tabela de características por linha, preços por linha e pendências destacadas', () => {
    const f = (key: string, value: string | null, label = key): AssemblyField => ({ key, label, value, reason: value ? null : 'manual', source: null });
    const common = [f('project', 'Asa Branca'), f('client', 'ENGIE'), f('recipient', 'ENGIE'), f('reference', null, 'Referência'), f('revision', '00'),
      f('issue_date', '01/12/2026'), f('issue_date_long', '01 de dezembro de 2026'), f('proposal_number_pt', '2026-050-LT-ENGIE-Asa-Branca-PT-R0'),
      f('proposal_number_pc', '2026-050-LT-ENGIE-Asa-Branca-PC-R0'), f('document_number', '2026-050-LT-ENGIE-Asa-Branca'), f('opportunity_code', '2026-050'), f('elaborated_by', null, 'Elaborado por'),
      f('states', 'BA, ES'), f('municipalities', null, 'Municípios'), f('lines_list', 'LT Trecho 1\nLT Trecho 2'), f('project_description', null, 'Descrição'), f('price_base_date', 'fevereiro de 2026')];
    const line = (n: number) => ({ number: n, fields: ['line_name', 'line_length', 'circuit_type', 'conductor', 'phases', 'cables_per_phase', 'bundle', 'shield_wire', 'opgw', 'insulator', 'suspension_strings', 'dead_end_strings', 'structures']
      .map((k) => f(k, k === 'opgw' ? null : `${k} L${n}`, k)) });
    const prices = { lines: [1, 2].map((n) => ({ number: n, fields: [f('price_line_name', `LT Trecho ${n}`), f('price_with_reidi', `R$ ${n},00`), f('price_without_reidi', null, 'Valor sem REIDI')] })),
      total: [f('total_with_reidi', 'R$ 3,00'), f('total_without_reidi', null, 'Total sem REIDI')] };
    const pt = fillTemplate(markTemplate(new Uint8Array(fs.readFileSync(original('PT'))), 'PT').bytes, { common, lines: [line(1), line(2)], prices });
    const ptText = allParagraphTexts(DocxPackage.open(pt.bytes).read('word/document.xml'));
    // Lista de linhas: um parágrafo (item da lista) por linha.
    expect(ptText).toEqual(expect.arrayContaining(['LT Trecho 1', 'LT Trecho 2']));
    expect(ptText).toContain('line_name L1');
    expect(ptText).toContain('line_name L2');
    expect(ptText.filter((t) => t === '[PENDENTE: opgw]')).toHaveLength(2);
    expect(ptText.join('\n')).toContain('Apresentamos a nossa Proposta Técnica nº 2026-050-LT-ENGIE-Asa-Branca-PT-R0');
    expect(pt.leftovers).toEqual([]);
    expect(pt.fields.filter((x) => x.key === 'conductor').map((x) => x.line)).toEqual([1, 2]);

    const pc = fillTemplate(markTemplate(new Uint8Array(fs.readFileSync(original('PC'))), 'PC').bytes, { common, lines: [], prices });
    const pcText = allParagraphTexts(DocxPackage.open(pc.bytes).read('word/document.xml'));
    expect(pcText).toEqual(expect.arrayContaining(['LT Trecho 1', 'R$ 1,00', 'LT Trecho 2', 'R$ 2,00', 'R$ 3,00']));
    expect(pcText.some((t) => /^A data base da proposta .+ fevereiro de 2026./.test(t))).toBe(true);
    expect(pc.fields.find((x) => x.key === 'total_without_reidi')).toMatchObject({ status: 'pending' });
    expect(pc.leftovers).toEqual([]);
  });
});
