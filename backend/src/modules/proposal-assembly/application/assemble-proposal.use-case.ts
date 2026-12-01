import { Inject, Injectable } from '@nestjs/common';
import { buildXLSX } from '@rag-ofertas/spreadsheets';
import { ConflictError, InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { PROJECT_SOURCE_READER, type ProjectSourceReader } from '../../project-page/application/ports.js';
import { ProjectPageQueries } from '../../project-page/application/project-page.queries.js';
import { commonFields, lineFields, priceFields, proposalBase, type AssemblyData, type FilledField } from '../domain/field-map.js';
import { compareFields, safeFolder } from '../domain/revision.js';
import { ClientModels } from './client-models.use-case.js';
import {
  ASSEMBLY_SOURCE_READER, PROPOSAL_DRAFT_REPOSITORY, PROPOSAL_FILE_STORE, TEMPLATE_FILLER, TEMPLATE_STORE,
  type AssemblySourceReader, type DraftFile, type HistogramSheet, type ProposalDraftRepository, type ProposalFileStore, type TemplateFiller, type TemplateStore,
} from './ports.js';

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Montagem da proposta (PT, PC e histograma) a partir dos templates marcados, com o registro de cada campo. */
@Injectable()
export class AssembleProposal {
  constructor(
    private readonly page: ProjectPageQueries,
    @Inject(PROJECT_SOURCE_READER) private readonly projectSources: ProjectSourceReader,
    @Inject(ASSEMBLY_SOURCE_READER) private readonly sources: AssemblySourceReader,
    @Inject(PROPOSAL_DRAFT_REPOSITORY) private readonly drafts: ProposalDraftRepository,
    @Inject(TEMPLATE_STORE) private readonly templates: TemplateStore,
    @Inject(PROPOSAL_FILE_STORE) private readonly store: ProposalFileStore,
    @Inject(TEMPLATE_FILLER) private readonly filler: TemplateFiller,
    private readonly clientModels: ClientModels,
  ) {}

  private defaultFolder(folder: string, scope: string, revision: number) {
    return [slug(folder), scope ? slug(scope) : null, `R${revision}`].filter(Boolean).join('/');
  }

  /** Situação da montagem: proposta entregue, templates, revisões e a próxima pasta sugerida. */
  async view(opportunityId: string, requested: string) {
    const page = await this.page.get(opportunityId, requested);
    const scope = page.scope;
    const [delivered, drafts, pt, pc] = await Promise.all([
      this.sources.deliveredProposal(opportunityId, scope), this.drafts.list(opportunityId, scope), this.templates.read('PT'), this.templates.read('PC'),
    ]);
    const next = drafts.length ? Math.max(...drafts.map((d) => d.revision)) + 1 : 0;
    const client = page.fields.find((f) => f.key === 'client')?.value ?? null, project = page.fields.find((f) => f.key === 'project')?.value ?? null;
    const base = proposalBase({ opportunity: page.opportunity, scope }, client, project);
    return {
      scope, scopes: page.scopes, opportunity: page.opportunity, workbook: page.workbook, offerControl: page.offerControl,
      delivered, templates: { PT: pt?.name ?? null, PC: pc?.name ?? null },
      nextRevision: next, defaultFolder: this.defaultFolder(page.opportunity.folder, scope, next),
      nextFiles: [`${base}-PT-R${next}.docx`, `${base}-PC-R${next}.docx`, `${base}-Histograma-R${next}.xlsx`],
      drafts,
    };
  }

  /**
   * Monta a próxima revisão. `allowDelivered` só no comando de conferência com a proposta entregue (tarefa 5.1).
   * Sem gravação quando algum arquivo já existe na pasta de destino.
   */
  async assemble(opportunityId: string, requested: string, input: { folder?: string; complementaryFileIds?: string[]; issueDate?: Date }, options: { allowDelivered?: boolean; record?: boolean } = {}) {
    const page = await this.page.get(opportunityId, requested);
    const scope = page.scope;
    if (!page.workbook) throw new InvalidInputError('Sem planilha de custo vigente extraída: indique e extraia a planilha antes de montar a proposta');
    if (!options.allowDelivered) {
      const delivered = await this.sources.deliveredProposal(opportunityId, scope);
      if (delivered.length) throw new ConflictError(`A oportunidade já tem proposta entregue (${delivered.length} arquivo(s) em "Proposta Entregue"): o sistema só analisa a proposta, na página do projeto e no dashboard`);
    }
    const [workbook, prices, drafts, pt, pc] = await Promise.all([
      this.projectSources.workbook(opportunityId, scope), this.sources.prices(opportunityId, scope), this.drafts.list(opportunityId, scope),
      this.templates.read('PT'), this.templates.read('PC'),
    ]);
    if (!workbook) throw new InvalidInputError('Sem planilha de custo vigente extraída');
    if (!pt || !pc) throw new InvalidInputError('Templates marcados não encontrados em templates/marcadores: rode "npm run mark-templates -w backend"');
    const previous = drafts.length ? drafts.reduce((a, b) => (a.revision > b.revision ? a : b)) : null;
    const revision = previous ? previous.revision + 1 : 0;
    const folder = safeFolder(input.folder?.trim() || this.defaultFolder(page.opportunity.folder, scope, revision));
    if (!folder) throw new InvalidInputError('Pasta de destino inválida: use uma subpasta relativa, sem ".."');
    const complementary = input.complementaryFileIds?.length ? await this.sources.files(opportunityId, input.complementaryFileIds) : [];

    const data: AssemblyData = { opportunity: page.opportunity, scope, revision, issueDate: input.issueDate ?? new Date(), workbook, page: page.fields, prices };
    const common = commonFields(data);
    const lines = workbook.lines.map((l) => ({ number: l.number, fields: lineFields(data, l.number) }));
    const priceTable = priceFields(data);
    const client = page.fields.find((f) => f.key === 'client')?.value ?? null, project = page.fields.find((f) => f.key === 'project')?.value ?? null;
    const base = proposalBase(data, client, project);

    const ptOut = this.filler.fill(pt.bytes, { common, lines, prices: priceTable });
    const pcOut = this.filler.fill(pc.bytes, { common, lines: [], prices: priceTable });
    const histogram = await histogramBytes(await this.sources.histogram(workbook.ref));
    const clientFiles = await this.clientModels.assemblyOutputs(opportunityId, scope);
    const ext = (name: string) => (/\.xlsm$/i.test(name) ? 'xlsm' : 'xlsx');
    const files: (DraftFile & { bytes: Uint8Array })[] = [
      { kind: 'PT', name: `${base}-PT-R${revision}.docx`, bytes: ptOut.bytes },
      { kind: 'PC', name: `${base}-PC-R${revision}.docx`, bytes: pcOut.bytes },
      ...(histogram ? [{ kind: 'histogram' as const, name: `${base}-Histograma-R${revision}.xlsx`, bytes: histogram }] : []),
      ...clientFiles.files.map((f) => ({ kind: f.kind, name: `${base}-${f.kind === 'prices' ? 'Planilha-de-Precos' : 'Cronograma'}-R${revision}.${ext(f.document.name)}`, bytes: f.bytes })),
    ];
    const clash = await this.store.existing(folder, files.map((f) => f.name));
    if (clash.length) throw new ConflictError(`Já existe na pasta de destino ${folder}: ${clash.join(', ')}. Indique outra pasta ou gere a revisão seguinte; nenhum arquivo foi gravado.`);
    await this.store.writeAll(folder, files);

    const fields = mergeFields(ptOut.fields, pcOut.fields, clientFiles.fields);
    if (!histogram) fields.push({ key: 'histogram', label: 'Histograma', line: null, status: 'pending', value: null, reason: 'histograma vazio na planilha vigente (H{n})', source: null });
    const leftovers = [...ptOut.leftovers.map((x) => `PT: ${x}`), ...pcOut.leftovers.map((x) => `PC: ${x}`), ...clientFiles.leftovers];
    const changes = previous ? compareFields(previous.fields, fields) : null;
    if (options.record === false) return { draft: null, folder, files: files.map(({ kind, name }) => ({ kind, name })), fields, leftovers, changes };
    const draft = await this.drafts.save({
      opportunityId, scope, revision, folder, files: files.map(({ kind, name }) => ({ kind, name })), fields, leftovers, complementary, changes, extractionId: workbook.ref.extractionId,
    });
    return { draft, folder, files: draft.files, fields, leftovers, changes };
  }

  async approve(draftId: string) {
    const d = await this.drafts.approve(draftId);
    if (!d) throw new NotFoundError(`Revisão ${draftId} não encontrada`);
    return d;
  }

  /** Arquivo gerado de uma revisão (para "Abrir minuta"). */
  async file(draftId: string, name: string) {
    const d = await this.drafts.get(draftId);
    if (!d) throw new NotFoundError(`Revisão ${draftId} não encontrada`);
    const f = d.files.find((x) => x.name === name);
    if (!f) throw new NotFoundError(`Arquivo ${name} não pertence à revisão R${d.revision}`);
    return { name: f.name, bytes: await this.store.read(d.folder, f.name) };
  }
}

/** Campos dos dois documentos, sem repetir o mesmo marcador e linha. */
function mergeFields(...lists: FilledField[][]): FilledField[] {
  const out = new Map<string, FilledField>();
  for (const f of lists.flat()) out.set(`${f.key}|${f.line ?? ''}`, f);
  return [...out.values()];
}

const BLOCK: Record<string, string> = { labor_by_activity: 'Mão de obra por fase', total_labor: 'Total de mão de obra', direct_staff: 'Pessoal direto', indirect_staff: 'Pessoal indireto', equipment: 'Equipamentos' };

/** Histograma da proposta em .xlsx: uma aba por linha (H{n}) e a do projeto (HT), em quantidade por mês; null sem dado. */
export async function histogramBytes(sheets: HistogramSheet[]): Promise<Uint8Array | null> {
  const used = sheets.filter((s) => s.rows.some((r) => r.values.some((v) => v)));
  if (!used.length) return null;
  const blob = buildXLSX(used.map((s) => ({
    name: s.sheet,
    cols: [
      { h: 'Bloco', k: 'block', w: 22 }, { h: 'Item', k: 'name', w: 40 },
      ...s.months.map((m, i) => ({ h: m.date ? `M${m.number} ${m.date.slice(0, 7)}` : `M${m.number}`, k: `m${i}`, f: 'int' as const, w: 12 })),
    ],
    rows: s.rows.map((r) => ({ block: BLOCK[r.block] ?? r.block, name: r.name, ...Object.fromEntries(r.values.map((v, i) => [`m${i}`, v])) })),
  })));
  return new Uint8Array(await blob.arrayBuffer());
}
