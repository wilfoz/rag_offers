import { describe, expect, it } from 'vitest';
import { commonFields, counted, lineFields, priceFields, proposalBase, type AssemblyData, type PriceSet } from '../../../src/modules/proposal-assembly/domain/field-map.js';
import { compareFields, safeFolder, type ComparableField } from '../../../src/modules/proposal-assembly/domain/revision.js';
import type { CellDatum, PageField } from '../../../src/modules/project-page/domain/page-fields.js';

const ref = { extractionId: '7', fileId: '70', fileName: 'Calculo LT R3.xlsx', path: '2026-050 - LT - ENGIE - Asa Branca/Calculo LT R3.xlsx', revision: 'R3', extractedAt: null };
const cell = (sheet: string, line: number | null, key: string, value: string | number | null, source: string): CellDatum => ({ sheet, line, group: '', key, value, source });
const pageField = (key: string, value: string | null): PageField => ({
  key, section: 'general', label: key, status: value ? 'filled' : 'pending', value, reason: value ? null : 'não encontrado nos documentos',
  source: value ? { kind: 'document', title: key, value, file: { path: 'RFP.pdf' }, location: 'seção 1' } : null,
});

function data(over: Partial<AssemblyData> = {}): AssemblyData {
  return {
    opportunity: { id: '1', folder: '2026-050 - LT - ENGIE - Asa Branca', code: '2026-050', client: null, project: null, category: 'opportunity' },
    scope: '', revision: 0, issueDate: new Date(2026, 11, 1),
    workbook: {
      ref,
      lines: [{ number: 1, name: 'Asa Branca - Pindaí', voltageKv: 500, lengthKm: 123.45, states: [], source: { name: 'Datos!C5', lengthKm: 'R1!D7' } }],
      indicators: [cell('R1', 1, 'circuits', 2, 'R1!D9')],
      technical: [
        cell('Condutores', 1, 'main_conductor', 'CAA Rail', 'Condutores!C4'),
        cell('Condutores', 1, 'cables_per_phase', 4, 'Condutores!C6'),
        cell('CG', 1, 'km|ACERO|EHS 3/8"', 246.9, 'CG!E10'),
        cell('CG', 1, 'km|OPGW|OPGW 14,4 (24FO)', 123.45, 'CG!E12'),
        cell('CG', 1, 'km|ALUMINIO|Dotterel', 0, 'CG!E11'),
        cell('Cadenas', 1, 'string|Cadeias Suspensão I (1 X 210 kN)|insulator_type', 'Vidro 160 kN', 'Cadenas!D5'),
        cell('Cadenas', 1, 'string|Cadeias Ancoragem (2 X 240 kN)|insulator_type', 'Vidro 160 kN', 'Cadenas!D9'),
        cell('Torres', 1, 'guyed', 180, 'Torres!F20'),
        cell('Torres', 1, 'self_supporting', 0, 'Torres!F21'),
      ],
    },
    page: [pageField('client', 'ENGIE Brasil'), pageField('project', 'Asa Branca'), pageField('states', 'BA'), pageField('municipalities', null), pageField('price_base_date', 'Preços em fevereiro de 2026')],
    prices: { with: null, without: null, reason: { with: 'nenhuma planilha com REIDI indicada e extraída para este escopo', without: 'nenhuma planilha sem REIDI indicada e extraída para este escopo' } },
    ...over,
  };
}

const byKey = <T extends { key: string }>(list: T[]) => Object.fromEntries(list.map((f) => [f.key, f]));

describe('mapa de campos da proposta', () => {
  it('número da proposta pela pasta, cliente da página e revisão', () => {
    const f = byKey(commonFields(data({ revision: 2 })));
    expect(f.proposal_number_pt.value).toBe('2026-050-LT-ENGIE-BRASIL-Asa-Branca-PT-R2');
    expect(f.revision.value).toBe('02');
    expect(f.issue_date_long.value).toBe('01 de dezembro de 2026');
    expect(f.client.source).toMatchObject({ kind: 'document', file: { path: 'RFP.pdf' } });
  });

  it('nos estudos de leilão o lote entra no nome', () => {
    expect(proposalBase({ opportunity: { ...data().opportunity, folder: '004-2026', code: '004-2026' }, scope: 'Lote 02' }, 'Axia', null)).toBe('004-2026-LT-AXIA-Lote-02');
  });

  it('sem fonte: pendente com o motivo; data-base só no formato do template', () => {
    const f = byKey(commonFields(data()));
    expect(f.municipalities).toMatchObject({ value: null, reason: 'não encontrado nos documentos' });
    expect(f.reference.value).toBeNull();
    expect(f.price_base_date.value).toBe('fevereiro de 2026');
    const g = byKey(commonFields(data({ page: [pageField('price_base_date', 'data do edital')] })));
    expect(g.price_base_date.value).toBeNull();
    expect(g.price_base_date.reason).toContain('não traz o dado no formato do template');
  });

  it('tabela de características com a fonte de cada valor', () => {
    const f = byKey(lineFields(data(), 1));
    expect(f.line_length.value).toBe('123,5 km');
    expect(f.circuit_type.value).toBe('Duplo');
    expect(f.phases.value).toBe('06 (seis)');
    expect(f.cables_per_phase.value).toBe('04 (quatro) cabo(s)');
    expect(f.bundle.value).toBe('Quádruplo');
    expect(f.shield_wire.value).toBe('EHS 3/8"');
    expect(f.opgw.value).toBe('OPGW 14,4 (24FO)');
    expect(f.suspension_strings.value).toBe('Cadeias Suspensão I (1 X 210 kN)');
    expect(f.dead_end_strings.value).toBe('Cadeias Ancoragem (2 X 240 kN)');
    expect(f.insulator.value).toBe('Vidro 160 kN');
    expect(f.structures.value).toBe('Estaiada');
    expect(f.conductor.source).toMatchObject({ kind: 'workbook', sheet: 'Condutores', cell: 'C4' });
  });

  it('tabela de características sem dado: pendente, nunca o valor de exemplo', () => {
    const d = data();
    d.workbook = { ...d.workbook, indicators: [], technical: [] };
    const f = byKey(lineFields(d, 1));
    for (const k of ['circuit_type', 'phases', 'conductor', 'bundle', 'shield_wire', 'opgw', 'insulator', 'structures']) expect(f[k].value).toBeNull();
  });

  it('preços com REIDI; sem a planilha sem REIDI a coluna fica pendente', () => {
    const w: PriceSet = { ref, reidi: 'with_reidi', how: 'indicada pelo orçamentista', lines: [{ number: 1, sale: 1234567.891, source: 'R1!H50' }], total: { sale: 1234567.891, source: 'RT!H80' } };
    const p = priceFields(data({ prices: { with: w, without: null, reason: { with: null, without: 'nenhuma planilha sem REIDI indicada e extraída para este escopo' } } }));
    const l = byKey(p.lines[0].fields);
    expect(l.price_with_reidi.value).toBe('R$ 1.234.567,89');
    expect(l.price_with_reidi.source).toMatchObject({ sheet: 'R1', cell: 'H50' });
    expect(l.price_without_reidi).toMatchObject({ value: null, reason: 'nenhuma planilha sem REIDI indicada e extraída para este escopo' });
    expect(byKey(p.total).total_without_reidi.value).toBeNull();
  });

  it('números por extenso', () => {
    expect(counted(3)).toBe('03 (três)');
    expect(counted(13)).toBe('13');
  });
});

describe('revisões', () => {
  const f = (key: string, value: string | null, line: number | null = null): ComparableField => ({ key, label: key, line, status: value ? 'filled' : 'pending', value });

  it('lista preenchidos, alterados, resolvidos e os que voltaram a ficar pendentes', () => {
    const changes = compareFields(
      [f('client', 'ENGIE'), f('reference', null), f('conductor', 'Rail', 1), f('opgw', 'OPGW 24FO', 1), f('project', 'Asa Branca')],
      [f('client', 'ENGIE'), f('reference', 'RFP-001'), f('conductor', 'Bluebird', 1), f('opgw', null, 1), f('project', 'Asa Branca'), f('conductor', 'Rail', 2)],
    );
    expect(changes.map((c) => [c.key, c.line, c.kind])).toEqual([
      ['reference', null, 'resolved'], ['conductor', 1, 'changed'], ['opgw', 1, 'pending'], ['conductor', 2, 'filled'],
    ]);
    expect(changes[1]).toMatchObject({ before: 'Rail', after: 'Bluebird' });
    // Revisão e número da proposta mudam sempre: não entram.
    expect(compareFields([f('revision', '00'), f('proposal_number_pt', 'X-PT-R0')], [f('revision', '01'), f('proposal_number_pt', 'X-PT-R1')])).toEqual([]);
  });

  it('pasta de destino só relativa e sem ".."', () => {
    expect(safeFolder('2026-050\\R1')).toBe('2026-050/R1');
    expect(safeFolder(' a / b ')).toBe('a/b');
    expect(safeFolder('../fora')).toBeNull();
    expect(safeFolder('a/../../b')).toBeNull();
    expect(safeFolder('C:/x')).toBeNull();
    expect(safeFolder('')).toBeNull();
  });
});
