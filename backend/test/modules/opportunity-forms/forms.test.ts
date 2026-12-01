import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORM_TEMPLATES, contractFormAllowed, formValues, type FormData, type FormValue } from '../../../src/modules/opportunity-forms/domain/form-map.js';
import { riskCellText, validateProposals, type RiskCandidate } from '../../../src/modules/opportunity-forms/domain/form-risks.js';
import { fillForm, formTexts, setCellText } from '../../../src/modules/opportunity-forms/infrastructure/fill-form.js';
import type { PageField } from '../../../src/modules/project-page/domain/page-fields.js';

const ref = { extractionId: '4', fileId: '70', fileName: 'Calculo LT R3.xlsx', path: '2 - Estudo de Custo/Calculo LT R3.xlsx', revision: 'R3', extractedAt: null };
const page = (key: string, value: string | null): PageField => ({
  key, section: 'general', label: key, status: value ? 'filled' : 'pending', value, reason: value ? null : 'não encontrado nos documentos do cliente',
  source: value ? { kind: 'document', title: key, value, file: { path: 'RFP.pdf' }, location: 'página 3' } : null,
});

const data = (over: Partial<FormData> = {}): FormData => ({
  opportunity: { folder: '2026-050 - LT - ENGIE - Asa Branca', code: '2026-050' },
  page: [page('project', 'LT 500kV Medeiros Neto II – João Neiva 2'), page('client', 'ENGIE'), page('states', 'BA, ES'), page('rfp_received', '06/04/2026'),
    page('proposal_delivery', '10/04/2026'), page('execution_term', '18 meses após a OS'), page('advance', null), page('payment', 'Pagamento 30 dias após medição'),
    page('penalties', 'Multa de 0,1% ao dia, limitada a 10%'), page('guarantee', null)],
  workbook: { ref, lines: [{ number: 1, name: 'Trecho 1', voltageKv: 500, lengthKm: 101.43, states: [], source: { name: 'Datos!C5' } }], indicators: [], technical: [] },
  economics: { saleTotal: { value: 120000000, ref: 'RT!S42' }, grossMarginPct: { value: 0.2125, ref: 'BDI!E19' }, workbook: ref },
  budget: { value: 'BRL 115.000.000,00', source: { kind: 'workbook', title: 'Valor estimado', value: '115M', file: { path: 'CONTROLE.xlsx' }, sheet: 'PROGRAMACIÓN', cell: 'K400', revision: '' } },
  ...over,
});

const TEMPLATES = path.resolve(__dirname, '..', '..', '..', '..', 'templates', 'fichas');
const template = (f: 'A' | 'B' | 'C') => path.join(TEMPLATES, FORM_TEMPLATES[f]);

describe('fichas: valores', () => {
  it('cada valor com a fonte; sem fonte, o motivo', () => {
    const v = formValues(data());
    expect(v.get('country')).toMatchObject({ value: 'Brasil (BA, ES)', source: { kind: 'document', file: { path: 'RFP.pdf' } } });
    expect(v.get('scope')?.value).toBe('LT Trecho 1 (101,4 km)');
    expect(v.get('sale_total')).toMatchObject({ value: 'BRL 120.000.000,00', source: { sheet: 'RT', cell: 'S42' } });
    expect(v.get('gross_margin')?.value).toBe('21,25 %');
    expect(v.get('code')?.value).toBe('2026-050');
    expect(v.get('advance')).toMatchObject({ value: null, reason: 'não encontrado nos documentos do cliente' });
    expect(formValues(data({ workbook: null, budget: null })).get('scope')?.reason).toBe('sem planilha vigente extraída');
  });

  it('a 06.06C só depois da oferta ganha', () => {
    expect(contractFormAllowed('won').allowed).toBe(true);
    expect(contractFormAllowed('in_progress')).toMatchObject({ allowed: false });
    expect(contractFormAllowed(null).allowed).toBe(false);
  });
});

describe('fichas: riscos propostos', () => {
  const c = (id: string, origin: RiskCandidate['origin']): RiskCandidate => ({ id, origin, text: id, detail: null, ref: `${id} ref`, source: { kind: 'document', title: id, value: id, file: { path: 'x' }, location: 'p. 1' } });
  it('só linhas da tabela e identificadores existentes; linhas repetidas se juntam', () => {
    const { valid, dropped } = validateProposals([
      { topic: 'Penalizaciones', ids: ['R1', 'R9'], summary: 'Multa de 0,1% al día.' },
      { topic: 'penalizaciones', ids: ['K2'], summary: 'Límite 10%.' },
      { topic: 'Tema inventado', ids: ['R1'], summary: 'x' },
      { topic: 'Garantía', ids: ['R9'], summary: 'y' },
    ], [c('R1', 'rfp'), c('K2', 'workbook')]);
    expect(valid).toHaveLength(1);
    expect(valid[0]).toMatchObject({ topic: 'Penalizaciones', summary: 'Multa de 0,1% al día. Límite 10%.' });
    expect(valid[0].candidates.map((x) => x.id)).toEqual(['R1', 'K2']);
    expect(dropped).toBe(2);
    expect(riskCellText('Resumen.', ['RFP.pdf, página 3', 'Risk1!C11', 'Risk1!C11'])).toBe('Resumen.\nFuente: RFP.pdf, página 3; Risk1!C11');
  });

  it('texto da célula: um parágrafo por linha, com a formatação do primeiro', () => {
    const cell = '<w:tc><w:tcPr/><w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t>guía</w:t></w:r></w:p><w:p><w:r><w:t>otra</w:t></w:r></w:p></w:tc>';
    expect(setCellText(cell, 'a & b\nc')).toBe('<w:tc><w:tcPr/><w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">a &amp; b</w:t></w:r></w:p><w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">c</w:t></w:r></w:p></w:tc>');
  });
});

describe.skipIf(!fs.existsSync(template('A')) || !fs.existsSync(template('C')))('fichas em branco da empresa', () => {
  const values = (): Map<string, FormValue> => formValues(data());

  it('06.06A: campos com dado preenchidos, manuais com o texto-guia, original sem mudança', () => {
    const before = fs.readFileSync(template('A'));
    const r = fillForm(new Uint8Array(before), 'A', values(), []);
    const t = formTexts(r.bytes).join('\n');
    expect(t).toContain('LT 500kV Medeiros Neto II – João Neiva 2');
    expect(t).toContain('Brasil (BA, ES)');
    expect(t).toContain('06/04/2026');
    expect(t).toContain('10/04/2026');
    expect(t).toMatch(/Alcance: LT Trecho 1 \(101,4 km\)/);
    expect(t).toContain('BRL 115.000.000,00');
    expect(t).toContain('Multa de 0,1% ao dia, limitada a 10%');
    expect(t).toContain('EPC/Subcontrato/O&M');
    expect(r.fields.filter((f) => f.status === 'pending').map((f) => [f.key, f.reason])).toEqual([['advance', 'não encontrado nos documentos do cliente']]);
    expect(r.fields.every((f) => f.reason !== 'rótulo não encontrado na ficha')).toBe(true);
    expect(r.manual).toContain('Tipo de oferta');
    expect(r.unmatched).toEqual([]);
    expect(fs.readFileSync(template('A')).equals(before)).toBe(true);
  });

  it('06.06C: identificação, importe do contrato e riscos na coluna "Aspecto valorado"', () => {
    const r = fillForm(new Uint8Array(fs.readFileSync(template('C'))), 'C', values(), [
      { topic: 'Penalizaciones', summary: 'Multa por retraso de 0,1% al día, límite de 10%.', refs: ['Minuta.pdf, página 12'] },
      { topic: 'Garantía', summary: 'Garantía de 24 meses desde el CAP.', refs: ['Risk1!C20'] },
    ]);
    const t = formTexts(r.bytes);
    expect(t).toContain('Código: 2026-050');
    expect(t).toContain('BRL 120.000.000,00');
    expect(t).toContain('LT Trecho 1 (101,4 km)');
    expect(t).toContain('Multa por retraso de 0,1% al día, límite de 10%.');
    expect(t).toContain('Fuente: Minuta.pdf, página 12');
    expect(r.risks).toBe(2);
    expect(r.unmatched).toEqual([]);
    expect(r.fields.every((f) => f.reason !== 'rótulo não encontrado na ficha')).toBe(true);
    // A pergunta-guia das linhas sem risco proposto continua.
    expect(t).toContain('Interconexión, commissioning, otros contratistas');
  });
});
