import { Inject, Injectable } from '@nestjs/common';
import { buildXLSX } from '@rag-ofertas/spreadsheets';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { CATEGORY_LABEL, COMPLIANCE_LABEL, COMPLIANCE_VALUES, RESPONSIBLE_LABEL, isUnboundedContractorRisk, type Compliance } from '../domain/requirement.js';
import { OUTPUT_WRITER, RFP_ANALYSIS_REPOSITORY, RFP_SOURCE_READER, type OutputWriter, type RfpAnalysisRepository, type RfpSourceReader } from './ports.js';

/** Consulta da análise, confirmação do atendimento e exportação. */
@Injectable()
export class RfpAnalysisQueries {
  constructor(
    @Inject(RFP_ANALYSIS_REPOSITORY) private readonly analyses: RfpAnalysisRepository,
    @Inject(RFP_SOURCE_READER) private readonly sources: RfpSourceReader,
    @Inject(OUTPUT_WRITER) private readonly output: OutputWriter,
  ) {}

  /** Última análise do escopo com as exigências, os riscos e a lista de questionamentos. */
  async latest(opportunityId: string, scope: string) {
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const a = await this.analyses.latest(opportunityId, scope);
    if (!a) return { analysis: null, costWorkbook: null, requirements: [], risks: [], questions: [], summary: null };
    const { requirements, risks } = await this.analyses.items(a.id);
    const costWorkbook = a.costExtractionId ? await this.sources.costWorkbook(a.costExtractionId) : null;
    const count = (c: Compliance) => requirements.filter((r) => r.compliance === c).length;
    return {
      analysis: a, costWorkbook, requirements, risks,
      questions: requirements.filter((r) => r.compliance === 'to_clarify'),
      summary: {
        byCategory: Object.fromEntries(Object.keys(CATEGORY_LABEL).map((k) => [k, requirements.filter((r) => r.category === k).length])),
        byCompliance: Object.fromEntries(COMPLIANCE_VALUES.map((c) => [c, count(c)])),
        pendingConfirmation: requirements.filter((r) => r.complianceOrigin === 'suggested').length,
        unboundedContractorRisks: risks.filter(isUnboundedContractorRisk).length,
      },
    };
  }

  async scopes(opportunityId: string) {
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    return this.sources.scopes(opportunityId);
  }

  async confirm(requirementId: string, input: { compliance?: string; note?: string | null }) {
    if (!COMPLIANCE_VALUES.includes(input.compliance as Compliance)) throw new InvalidInputError(`Atendimento inválido: use ${COMPLIANCE_VALUES.join(', ')}`);
    const note = input.note?.trim() || null;
    if (note && note.length > 2000) throw new InvalidInputError('Observação longa demais (limite de 2.000 caracteres)');
    const r = await this.analyses.confirm(requirementId, input.compliance as Compliance, note);
    if (!r) throw new NotFoundError(`Exigência ${requirementId} não encontrada`);
    return r;
  }

  /** Planilha com Exigências, Riscos e Questionamentos, gravada como arquivo novo na pasta de destino. */
  async export(analysisId: string) {
    const a = await this.analyses.get(analysisId);
    if (!a) throw new NotFoundError(`Análise ${analysisId} não encontrada`);
    if (a.status !== 'completed') throw new InvalidInputError('A análise ainda não foi concluída');
    const o = (await this.sources.opportunity(a.opportunityId))!;
    const { requirements, risks } = await this.analyses.items(a.id);
    const source = (x: { documentName: string; memberPath: string; filePath: string | null; locator: string; revision: string | null }) => ({
      arquivo: x.memberPath ? `${x.filePath ?? ''} › ${x.memberPath}` : (x.filePath ?? x.documentName), local: x.locator, revisao: x.revision ?? '',
    });
    const reqRows = requirements.map((r) => ({
      n: r.position, categoria: CATEGORY_LABEL[r.category], exigencia: r.text, ...source(r), trecho: r.quote,
      atendimento: COMPLIANCE_LABEL[r.compliance], origem: r.complianceOrigin === 'confirmed' ? 'Confirmado' : 'Sugerido',
      sugestao: r.suggestedCompliance ? COMPLIANCE_LABEL[r.suggestedCompliance] : '', justificativa: r.justification ?? '', observacao: r.note ?? '',
      planilha: r.workbookFacts.map((f) => `${f.label} = ${f.value} (${f.sheet}${f.cell ? `!${f.cell}` : ''})`).join('; '),
    }));
    const wrap = 'wrap' as const;
    const blob = buildXLSX([
      { name: 'Exigências', rows: reqRows, cols: [
        { h: 'Nº', k: 'n', f: 'int', w: 6 }, { h: 'Categoria', k: 'categoria', w: 14 }, { h: 'Exigência', k: 'exigencia', f: wrap, w: 60 },
        { h: 'Atendimento', k: 'atendimento', w: 14 }, { h: 'Origem', k: 'origem', w: 12 }, { h: 'Sugestão do modelo', k: 'sugestao', w: 14 },
        { h: 'Justificativa', k: 'justificativa', f: wrap, w: 50 }, { h: 'Planilha de custo', k: 'planilha', f: wrap, w: 40 },
        { h: 'Observação', k: 'observacao', f: wrap, w: 30 }, { h: 'Arquivo', k: 'arquivo', f: wrap, w: 50 }, { h: 'Local', k: 'local', w: 22 },
        { h: 'Revisão', k: 'revisao', w: 9 }, { h: 'Trecho original', k: 'trecho', f: wrap, w: 60 },
      ] },
      { name: 'Riscos', rows: risks.map((r) => ({ n: r.position, risco: r.text, responsavel: RESPONSIBLE_LABEL[r.responsible], limite: r.limit ?? 'Sem limite informado', ...source(r), trecho: r.quote })), cols: [
        { h: 'Nº', k: 'n', f: 'int', w: 6 }, { h: 'Risco', k: 'risco', f: wrap, w: 60 }, { h: 'Responsável', k: 'responsavel', w: 14 },
        { h: 'Limite', k: 'limite', f: wrap, w: 30 }, { h: 'Arquivo', k: 'arquivo', f: wrap, w: 50 }, { h: 'Local', k: 'local', w: 22 },
        { h: 'Revisão', k: 'revisao', w: 9 }, { h: 'Trecho original', k: 'trecho', f: wrap, w: 60 },
      ] },
      { name: 'Questionamentos', rows: reqRows.filter((r) => r.atendimento === COMPLIANCE_LABEL.to_clarify), cols: [
        { h: 'Nº', k: 'n', f: 'int', w: 6 }, { h: 'Exigência', k: 'exigencia', f: wrap, w: 60 }, { h: 'Motivo', k: 'justificativa', f: wrap, w: 50 },
        { h: 'Arquivo', k: 'arquivo', f: wrap, w: 50 }, { h: 'Local', k: 'local', w: 22 }, { h: 'Trecho original', k: 'trecho', f: wrap, w: 60 },
      ] },
    ]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const date = new Date().toISOString().slice(0, 10);
    const label = (o.code ?? o.folder).replace(/[^\p{L}\p{N}.-]+/gu, '-');
    const scope = a.scope ? `-${a.scope.replace(/[^\p{L}\p{N}.-]+/gu, '-')}` : '';
    const path = await this.output.writeNew(`analise-rfp-${label}${scope}-${date}`, '.xlsx', bytes);
    return { path, requirements: requirements.length, risks: risks.length, questions: reqRows.filter((r) => r.atendimento === COMPLIANCE_LABEL.to_clarify).length };
  }
}
