// Leitura da aba PROGRAMACIÓN e regras do Controle de Ofertas, sem banco.
import { describe, expect, it } from 'vitest';
import { openWorkbookReader, serialToIsoDate } from '@rag-ofertas/spreadsheets';
import { auctionLotCandidates, currentRevision, matchRecords, parseLot, type MatchableRecord } from '../../../src/modules/offer-control/domain/matching.js';
import { cellText, decomposeCode, parseDeliveryDate } from '../../../src/modules/offer-control/domain/offer-control-record.js';
import { classifyOfferResult } from '../../../src/modules/offer-control/domain/offer-result.js';
import { parseOfferControlSheet } from '../../../src/modules/offer-control/infrastructure/offer-control-workbook-reader.js';
import { buildWorkbook } from '../../../../packages/spreadsheets/tests/synthetic-workbook.js';

const HEADER = { A8: 'ANO', B8: 'CODIGO', C8: 'AREA LIDER', D8: 'CLIENTE', E8: 'PROYECTO', F8: 'FECHA DE ENTREGA', G8: 'ANO DE APRESENTAÇÃO', H8: 'VALOR ESTIMADO', I8: 'OBSERVACIÓN', J8: 'STATUS', K8: 'FILTRO' };
const date = (v: unknown) => parseDeliveryDate(serialToIsoDate(v), v);

describe('leitura do controle', () => {
  it('decompõe códigos compostos, datas e textos com quebra de linha', () => {
    expect(decomposeCode(50)).toEqual({ text: '50', number: 50, suffix: null });
    expect(decomposeCode('70-2')).toEqual({ text: '70-2', number: 70, suffix: '2' });
    expect(decomposeCode('26A')).toEqual({ text: '26A', number: 26, suffix: 'A' });
    expect(decomposeCode('3-SE')).toEqual({ text: '3-SE', number: 3, suffix: 'SE' });
    expect(decomposeCode('XXX')).toEqual({ text: 'XXX', number: null, suffix: null });
    expect(date(46149)).toEqual({ date: '2026-05-07', text: null });
    expect(date('SIN FECHA')).toEqual({ date: null, text: 'SIN FECHA' });
    expect(date('05/09/2023 - PT\r\n25/09/2023 - PC')).toEqual({ date: '2023-09-05', text: '05/09/2023 - PT\n25/09/2023 - PC' });
    expect(cellText('  BESS Sol do Sertão\r\n1.\tSDS BESS – 60 MW  ')).toBe('BESS Sol do Sertão\n1. SDS BESS – 60 MW');
  });

  it('acha as colunas pelo cabeçalho, ignora o cabeçalho repetido e distingue revisões na mesma data', () => {
    const wb = openWorkbookReader(buildWorkbook({
      'PROGRAMACIÓN': {
        C3: 'CONTROLE DE OFERTAS', ...HEADER,
        A9: 2026, B9: 72, C9: 'SE/LT', D9: 'POTASSIO', E9: 'LT 500 kV\r\nPotássio', F9: 'SIN FECHA', J9: 'ELABORACIÓN',
        A13: 'ANO', B13: 'CODIGO', J13: 'STATUS',
        A14: 2026, B14: 50, D14: 'ENGIE', E14: 'Asa Branca', F14: 46149, J14: 'PRESENTADA REVISION ANTIGUA', K14: 0,
        A15: 2026, B15: 50, D15: 'ENGIE', E15: 'Asa Branca', F15: 46149, H15: 510000000, J15: 'Presentada contratada', K15: 1,
      },
    }));
    const p = parseOfferControlSheet(wb.read({ 'PROGRAMACIÓN': { rows: 100, cols: 12 } })['PROGRAMACIÓN'], 'CONTROLE.xlsx');
    expect(p.headerRow).toBe(8);
    expect(p.repeatedHeaders).toEqual([13]);
    expect(p.columns).toMatchObject({ year: 'A', code: 'B', status: 'J', currentFlag: 'K' });
    expect(p.records.map((r) => r.key)).toEqual(['2026|72|SIN FECHA|1', '2026|50|2026-05-07|1', '2026|50|2026-05-07|2']);
    expect(p.records[0]).toMatchObject({ project: 'LT 500 kV\nPotássio', deliveryDate: null, deliveryDateText: 'SIN FECHA', source: 'CONTROLE.xlsx · PROGRAMACIÓN!A9' });
    expect(p.records[2]).toMatchObject({ status: 'PRESENTADA CONTRATADA', estimatedValue: 510000000, currentFlag: 1, rowNumber: 15 });
  });
});

const rec = (id: string, o: Partial<MatchableRecord>): MatchableRecord =>
  ({ id, year: 2026, codeNumber: null, client: null, project: null, deliveryDate: null, status: null, currentFlag: 0, rowNumber: Number(id), ...o });

describe('regras', () => {
  it('classifica o resultado em ganha, perdida, encerrada e em andamento', () => {
    expect(classifyOfferResult('PRESENTADA CONTRATADA')).toBe('won');
    expect(classifyOfferResult('DENEGADA')).toBe('lost');
    for (const s of ['DESESTIMADA', 'DESCARTADA', 'ANULADA', 'PROYECTO PARALIZADO']) expect(classifyOfferResult(s)).toBe('closed');
    for (const s of ['ELABORACIÓN', 'PRESENTADA ESPERANDO RESOLUCIÓN', 'PRESENTADA REVISION ANTIGUA', null]) expect(classifyOfferResult(s)).toBe('in_progress');
  });

  it('liga propostas pelo ano e número base, e lotes de leilão pelo texto do projeto e pelo cliente', () => {
    const records = [
      rec('1', { codeNumber: 50 }),
      rec('2', { codeNumber: 70 }), // "70-2"
      rec('3', { codeNumber: 102, client: 'AXIA', project: 'Leillão 004/2026 - Lote 2 Subestações Linhas de Transmissão' }),
      rec('4', { codeNumber: 91, client: 'ARGO', project: 'Leilão 004/2026 - LOTE 2 Subestações Linha de Transmissão' }),
      rec('5', { codeNumber: 110, client: 'CELEO', project: 'LEILÃO 004/2026 - LOTE 4 Subestação Linha de Transmissão' }),
      rec('6', { codeNumber: 23, client: 'CELEO', project: 'LEILÃO 001/2026 - Lote 4 Subestações' }),
      rec('7', { codeNumber: 12 }),
      rec('8', { codeNumber: 111, client: 'CELEO', project: 'LEILÃO 004/2026 - LOTE 7' }),
      rec('9', { codeNumber: 120, client: 'OUTRA', project: 'Leilão 004/2026 - Lote 7' }),
      rec('10', { codeNumber: 113, client: 'ENGIE', project: 'Leillão 004/2026 - Lote 14 Subestações' }),
    ];
    const opportunities = [
      { id: 'a', folder: '2026-050 - LT - ENGIE - Asa Branca', category: 'proposal', code: '2026-050', scopes: [] },
      { id: 'b', folder: '2026-070 - LT - X - Y', category: 'proposal', code: '2026-070', scopes: [] },
      { id: 'c', folder: '004-2026', category: 'auction_study', code: '004-2026', scopes: ['Lote 02 (AXIA)', 'Lote 04', 'Lote 07', 'Lote 01', 'fichas oferta'] },
    ];
    const { matches, ambiguous, lotsWithoutRecord } = matchRecords(records, opportunities);
    expect(Object.fromEntries([...matches].map(([k, v]) => [k, `${v.opportunityId}:${v.scope}`]))).toEqual({ 1: 'a:', 2: 'b:', 3: 'c:Lote 02 (AXIA)', 5: 'c:Lote 04' });
    expect(ambiguous).toEqual([{ opportunityId: 'c', scope: 'Lote 07', codes: ['2026-111', '2026-120'] }]);
    expect(lotsWithoutRecord).toEqual([{ opportunityId: 'c', scope: 'Lote 01' }]);
    expect(parseLot('Lote 02 (AXIA)')).toEqual({ lot: 2, client: 'AXIA' });
    // "Lote 14" não é o lote 1.
    expect(auctionLotCandidates(records, '004-2026', 'Lote 01')).toEqual([]);
  });

  it('escolhe a revisão vigente e avisa marcações duplicadas ou ausentes', () => {
    const a = rec('1', { deliveryDate: '2026-04-01', currentFlag: 1, status: 'DENEGADA' });
    const b = rec('2', { deliveryDate: '2026-05-07', currentFlag: 1, status: 'PRESENTADA CONTRATADA' });
    const c = rec('3', { deliveryDate: '2026-03-01', currentFlag: 0 });
    expect(currentRevision([a, c])).toEqual({ current: a, warning: null });
    expect(currentRevision([b, a, c])).toMatchObject({ current: b, warning: expect.stringMatching(/2 revisões marcadas/) });
    expect(currentRevision([c, { ...a, currentFlag: 0 }])).toMatchObject({ current: { id: '1' }, warning: expect.stringMatching(/Nenhuma revisão/) });
    expect(currentRevision([])).toEqual({ current: null, warning: null });
  });
});
