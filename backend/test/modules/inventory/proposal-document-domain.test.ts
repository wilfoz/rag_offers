// Situação da análise de um documento anexado à proposta (add-proposal-documents): regra pura, sem banco.
import { describe, expect, it } from 'vitest';
import { attachmentSituation, type AttachmentFacts } from '../../../src/modules/inventory/domain/proposal-document.js';

const analyzedAt = new Date('2026-11-30T15:00:00Z');
const base: AttachmentFacts = { state: 'unchanged', extension: 'pdf', analysisStatus: 'pending', analyzedAt: null, task: null, document: null };
const at = (over: Partial<AttachmentFacts>) => attachmentSituation({ ...base, ...over });

describe('attachmentSituation', () => {
  it('nunca analisado: a analisar e precisa de análise', () => {
    expect(at({})).toEqual({ status: 'to_analyze', date: null, detail: null, needsAnalysis: true });
  });

  it('já analisado e sem alteração: data da análise, sem fila', () => {
    expect(at({ analysisStatus: 'analyzed', analyzedAt, document: { textStatus: 'text', statusDetail: null, sameContentPath: null } }))
      .toEqual({ status: 'analyzed', date: analyzedAt, detail: null, needsAnalysis: false });
  });

  it('alterado depois da análise: mudou e precisa de nova análise', () => {
    expect(at({ state: 'changed', analyzedAt })).toMatchObject({ status: 'changed', date: analyzedAt, needsAnalysis: true });
  });

  it('mesmo conteúdo de outro documento analisado na oportunidade', () => {
    const r = at({ analysisStatus: 'analyzed', analyzedAt, document: { textStatus: 'skipped', statusDetail: 'mesmo conteúdo do documento 7', sameContentPath: '5 - Proposta Entregue/PT.pdf' } });
    expect(r).toMatchObject({ status: 'same_content', detail: '5 - Proposta Entregue/PT.pdf', needsAnalysis: false });
  });

  it('na fila e em análise não pedem outra tarefa', () => {
    expect(at({ task: { status: 'pending', error: null, finishedAt: null } })).toMatchObject({ status: 'queued', needsAnalysis: false });
    expect(at({ task: { status: 'running', error: null, finishedAt: null } })).toMatchObject({ status: 'analyzing', needsAnalysis: false });
  });

  it('DWG: fora da análise, sem fila', () => {
    expect(at({ extension: 'dwg', analysisStatus: 'out_of_scope' })).toEqual({ status: 'out_of_scope', date: null, detail: 'DWG fora da análise', needsAnalysis: false });
  });

  it('formato sem leitura registrado pela análise: fora da análise com o motivo', () => {
    expect(at({ extension: 'jpg', analysisStatus: 'analyzed', analyzedAt, document: { textStatus: 'skipped', statusDetail: 'imagem solta fora da análise', sameContentPath: null } }))
      .toMatchObject({ status: 'out_of_scope', detail: 'imagem solta fora da análise' });
  });

  it('arquivo só na nuvem: orienta e não entra na fila', () => {
    expect(at({ extension: 'gdoc', analysisStatus: 'cloud_only' })).toMatchObject({ status: 'cloud_only', detail: expect.stringMatching(/off-line/), needsAnalysis: false });
  });

  it('falha da tarefa depois da última análise: mostra o erro e pode ser pedida de novo', () => {
    const task = { status: 'failed' as const, error: 'tempo de leitura esgotado', finishedAt: new Date('2026-12-01T10:00:00Z') };
    expect(at({ task })).toMatchObject({ status: 'failed', detail: 'tempo de leitura esgotado', needsAnalysis: true });
    expect(at({ state: 'changed', analyzedAt, task })).toMatchObject({ status: 'failed' });
    // Falha antiga, anterior à última análise: vale a mudança do arquivo.
    expect(at({ state: 'changed', analyzedAt: new Date('2026-12-02T10:00:00Z'), task })).toMatchObject({ status: 'changed' });
  });

  it('extração que falhou na análise: falha com o motivo do documento', () => {
    expect(at({ analysisStatus: 'analyzed', analyzedAt, document: { textStatus: 'failed', statusDetail: 'PDF corrompido', sameContentPath: null } }))
      .toMatchObject({ status: 'failed', detail: 'PDF corrompido', needsAnalysis: false });
  });

  it('erro de leitura ao conferir o conteúdo: não é dado como analisado', () => {
    expect(at({ readError: 'EBUSY: arquivo em uso' })).toMatchObject({ status: 'unreadable', detail: 'EBUSY: arquivo em uso', needsAnalysis: true });
    // Um erro de leitura não apaga uma análise já feita.
    expect(at({ analysisStatus: 'analyzed', analyzedAt, readError: 'x' })).toMatchObject({ status: 'analyzed' });
  });

  it('arquivo removido do inventário', () => {
    expect(at({ state: 'removed' })).toMatchObject({ status: 'removed', needsAnalysis: false });
  });
});
