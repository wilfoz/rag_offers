// Regras puras do inventário: nome da pasta, caminho do arquivo, escopo do estudo de custo e comparação.
import { describe, expect, it } from 'vitest';
import { opportunityAnalysisStatus } from '../../../src/modules/inventory/domain/analysis-status.js';
import { costScope } from '../../../src/modules/inventory/domain/cost-scope.js';
import { initialAnalysisStatus, isIgnoredFile, parseFilePath, stripNumbering } from '../../../src/modules/inventory/domain/file-path.js';
import { diffFiles, isUnderUnreadableFolder, type KnownFile } from '../../../src/modules/inventory/domain/inventory-diff.js';
import { parseOpportunityFolder } from '../../../src/modules/inventory/domain/opportunity-folder.js';

describe('parseOpportunityFolder', () => {
  it('nome no padrão (cenário da especificação)', () => {
    expect(parseOpportunityFolder('2026-050 - LT - ENGIE - Asa Branca')).toEqual({
      category: 'proposal', code: '2026-050', projectType: 'LT', client: 'ENGIE', project: 'Asa Branca',
    });
  });

  it('estudo de leilão (cenário da especificação)', () => {
    expect(parseOpportunityFolder('004-2026')).toEqual({ category: 'auction_study', code: '004-2026', projectType: null, client: null, project: null });
  });

  it.each([
    ['2026-026- LT - ISA ENERGIA - São José dos Campos - Taubaté', '2026-026', 'LT', 'ISA ENERGIA', 'São José dos Campos - Taubaté'],
    ['2026-011 - HV- AXIA ENERGIA - Anta', '2026-011', 'HV', 'AXIA ENERGIA', 'Anta'],
    ['2026-007 - BESS - HV - AXIA - Xingo, Igaporã III e Coxilha Negra', '2026-007', 'BESS + HV', 'AXIA', 'Xingo, Igaporã III e Coxilha Negra'],
    ['2026-049 - LT - ISA ENERGIA -  Projeto 23910', '2026-049', 'LT', 'ISA ENERGIA', 'Projeto 23910'],
    ['2026-100- BESS - LIGHTSOURCE - Iracema', '2026-100', 'BESS', 'LIGHTSOURCE', 'Iracema'],
    ['2026-024 - LT - ISA ENERGIA - Ribeirão Preto - Santa Bárbara D´Oeste', '2026-024', 'LT', 'ISA ENERGIA', 'Ribeirão Preto - Santa Bárbara D´Oeste'],
    ['2026-051 - LT - ISA ENERGIA - Projeto 24062 Bertioga II - São Sebastião', '2026-051', 'LT', 'ISA ENERGIA', 'Projeto 24062 Bertioga II - São Sebastião'],
    ['2026-066 - LT - ISA ENERGIA - Projeto 24062 – Bertioga II – São Sebastião (Projeto Executivo)', '2026-066', 'LT', 'ISA ENERGIA', 'Projeto 24062 – Bertioga II – São Sebastião (Projeto Executivo)'],
    ['2026-064 - UTE - HV - MDT - Biribeira', '2026-064', 'UTE + HV', 'MDT', 'Biribeira'],
  ])('nomes reais de BRA-2026: %s', (name, code, projectType, client, project) => {
    expect(parseOpportunityFolder(name)).toEqual({ category: 'proposal', code, projectType, client, project });
  });

  it('nome fora do padrão fica com os campos pendentes', () => {
    expect(parseOpportunityFolder('Modelos antigos')).toMatchObject({ category: 'non_standard', code: null, client: null });
    expect(parseOpportunityFolder('2026-090 - Cliente sem tipo')).toMatchObject({ category: 'non_standard', code: '2026-090', client: null });
  });
});

describe('parseFilePath', () => {
  it('arquivo em Proposta Entregue (cenário da especificação)', () => {
    expect(parseFilePath('5 - Proposta Entregue/5.4 - 03.06.2026 R1/Proposta Técnica/PT.pdf')).toMatchObject({
      section: 'Proposta Entregue', deliveryDate: '2026-06-03', revision: 'R1', extension: 'pdf', name: 'PT.pdf',
    });
  });

  it('remessa do cliente com data e sem revisão', () => {
    expect(parseFilePath('1- Documentos do Cliente/01 - 25.03.2026/ET/espec.pdf')).toMatchObject({ section: 'Documentos do Cliente', deliveryDate: '2026-03-25', revision: null });
  });

  it('data com hífens e revisão na mesma pasta', () => {
    expect(parseFilePath('5 - Proposta Entregue/5.4 - 30-04-2026 R3/x.zip')).toMatchObject({ deliveryDate: '2026-04-30', revision: 'R3' });
  });

  it('revisão da planilha de custo pelo nome do arquivo', () => {
    expect(parseFilePath('2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm')).toMatchObject({
      section: 'Estudo de Custo', deliveryDate: null, revision: 'R2', extension: 'xlsm',
    });
  });

  it('não confunde datas de dois dígitos nem datas inválidas', () => {
    expect(parseFilePath('2 - Estudo de Custo/Obsoleto-02-10-26/a.xlsx').deliveryDate).toBeNull();
    expect(parseFilePath('1 - Docs/31.04.2026/a.pdf').deliveryDate).toBeNull();
  });

  it('arquivo na raiz da oportunidade não tem seção', () => {
    expect(parseFilePath('leia-me.txt')).toMatchObject({ section: null, extension: 'txt' });
  });

  it('stripNumbering', () => {
    expect(stripNumbering('10 -  MOU e Solicitação de Clientes')).toBe('MOU e Solicitação de Clientes');
    expect(stripNumbering('2.1 - Planilha Custo')).toBe('Planilha Custo');
    expect(stripNumbering('Lote 04')).toBe('Lote 04');
  });
});

describe('situação inicial e arquivos ignorados', () => {
  it('DWG fica fora da análise; atalhos do Google Drive ficam como apenas na nuvem', () => {
    expect(initialAnalysisStatus('dwg')).toBe('out_of_scope');
    expect(initialAnalysisStatus('gsheet')).toBe('cloud_only');
    expect(initialAnalysisStatus('pdf')).toBe('pending');
  });

  it('ignora arquivos de sistema e travas do Office', () => {
    expect(isIgnoredFile('desktop.ini')).toBe(true);
    expect(isIgnoredFile('~$Calculo LT.xlsm')).toBe(true);
    expect(isIgnoredFile('Calculo LT.xlsm')).toBe(false);
  });
});

describe('costScope', () => {
  it('estudo de leilão: a subpasta do lote é o escopo', () => {
    expect(costScope('4 - Estudo de Custo/Lote 04/2 - Estudo de Custo/x.xlsm', 'auction_study')).toBe('Lote 04');
    expect(costScope('4 - Estudo de Custo/Lote 02 (AXIA)/a/b.xlsm', 'auction_study')).toBe('Lote 02 (AXIA)');
  });

  it('proposta comum: escopo único', () => {
    expect(costScope('2 - Estudo de Custo/2.1 - Planilha Custo/x.xlsm', 'proposal')).toBe('');
  });

  it('fora da seção de estudo de custo não tem escopo', () => {
    expect(costScope('3 - Cotações/x.xlsx', 'proposal')).toBeNull();
  });
});

describe('diffFiles e situação da análise', () => {
  const t = new Date('2026-05-01T12:00:00Z');
  const known = (path: string, o: Partial<KnownFile> = {}): KnownFile =>
    ({ id: path, path, size: 1, modifiedAt: t, hash: 'h', state: 'unchanged', analysisStatus: 'pending', ...o });

  it('classifica novos, inalterados, restaurados, a conferir e removidos; pasta ilegível não remove', () => {
    const d = diffFiles(
      [known('a'), known('b', { state: 'removed' }), known('c'), known('x/d'), known('e')],
      [{ path: 'a', size: 1, modifiedAt: t }, { path: 'b', size: 1, modifiedAt: t }, { path: 'c', size: 2, modifiedAt: t }, { path: 'n', size: 1, modifiedAt: t }],
      [{ path: 'x', error: 'EACCES' }],
    );
    expect(d.added.map((f) => f.path)).toEqual(['n']);
    expect(d.unchanged.map((f) => f.id)).toEqual(['a']);
    expect(d.restored.map((f) => f.known.id)).toEqual(['b']);
    expect(d.toVerify.map((f) => f.known.id)).toEqual(['c']);
    expect(d.removed.map((f) => f.id)).toEqual(['e']);
    expect(isUnderUnreadableFolder('x/d', [{ path: 'x', error: '' }])).toBe(true);
  });

  it('situação da análise da oportunidade', () => {
    expect(opportunityAnalysisStatus({ analyzed: 0, pending: 3, queued: 0 })).toBe('not_analyzed');
    expect(opportunityAnalysisStatus({ analyzed: 2, pending: 1, queued: 0 })).toBe('changed');
    expect(opportunityAnalysisStatus({ analyzed: 2, pending: 0, queued: 0 })).toBe('analyzed');
    expect(opportunityAnalysisStatus({ analyzed: 2, pending: 0, queued: 1 })).toBe('analyzing');
    // Arquivo esperando na fila, sem nenhum em execução: continua "Em análise".
    expect(opportunityAnalysisStatus({ analyzed: 2, pending: 5, queued: 5 })).toBe('analyzing');
  });
});
