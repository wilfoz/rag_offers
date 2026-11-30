import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { IndexChunks } from '../../documents/application/index-chunks.use-case.js';
import { Reindex } from '../../documents/application/reindex.use-case.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { parseFilters } from '../domain/search-filters.js';
import { PASSAGE_SEARCH, QUERY_LOG, type Citation, type FoundPassage, type PassageSearch, type QueryLog, type QueryRecord } from './ports.js';

export const PASSAGE_LIMIT = 12;
export const NOT_FOUND_MESSAGE = 'Informação não encontrada na base';

const label = (p: FoundPassage) => [
  `Oportunidade ${p.opportunityFolder}${p.client ? ` (cliente ${p.client})` : ''}`,
  `arquivo ${p.filePath}${p.memberPath ? ` › ${p.memberPath}` : ''}`,
  p.locator,
  p.revision ? `revisão ${p.revision}` : 'sem revisão',
  p.deliveryDate ? `remessa ${p.deliveryDate}` : null,
  p.isCurrent ? null : 'revisão anterior',
].filter(Boolean).join(' · ');

/** Consulta: busca os trechos com filtros e responde só com o que eles trazem, sempre com citação. */
@Injectable()
export class AskQuestion {
  constructor(
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(PASSAGE_SEARCH) private readonly search: PassageSearch,
    @Inject(QUERY_LOG) private readonly log: QueryLog,
    private readonly index: IndexChunks,
    private readonly reindex: Reindex,
  ) {}

  async execute(input: { question?: string; filters?: Record<string, unknown> }): Promise<QueryRecord & { message: string | null }> {
    const question = (input.question ?? '').trim();
    if (question.length < 3) throw new InvalidInputError('Escreva a pergunta');
    if (question.length > 2000) throw new InvalidInputError('Pergunta longa demais (limite de 2.000 caracteres)');
    const { filters, errors } = parseFilters(input.filters);
    if (errors.length) throw new InvalidInputError(errors.join('; '));

    // Índice de outro modelo ou em reindexação: a busca fica bloqueada até terminar.
    const status = await this.reindex.status();
    const blocked = (await this.index.blocker()) ?? (status.index?.status === 'reindexing' ? 'reindexação em andamento' : null);
    if (blocked) throw new ConflictError(`Busca bloqueada: ${blocked}`);

    const { vectors, model } = await this.gateway.embed([question], 'query', { query: true });
    const passages = await this.search.search(vectors[0], model, filters, PASSAGE_LIMIT);
    const numbered = passages.map((p, i) => ({ number: i + 1, text: p.content, label: label(p) }));
    const queryContext = { query: true, opportunityIds: filters.opportunityIds };
    const verified = passages.length
      ? await this.gateway.answerWithSources(question, numbered, queryContext)
      : { found: false, answer: '', citations: [], rejected: [] };
    const citations: Citation[] = verified.citations.map((c, i) => {
      const p = passages[c.passage - 1];
      return {
        number: i + 1, quote: c.quote, chunkId: p.chunkId, documentId: p.documentId, documentName: p.documentName, memberPath: p.memberPath,
        fileId: p.fileId, filePath: p.filePath, locator: p.locator, page: p.page, section: p.section, revision: p.revision,
        deliveryDate: p.deliveryDate, kind: p.kind, opportunityId: p.opportunityId, opportunityFolder: p.opportunityFolder,
        client: p.client, language: p.language, isCurrent: p.isCurrent,
      };
    });
    // As marcas [n] da resposta seguem a numeração dos trechos enviados; renumera pela ordem das citações.
    const renumber = new Map(verified.citations.map((c, i) => [c.passage, i + 1]));
    const answer = verified.found ? verified.answer.replace(/\[(\d+)\]/g, (_m, n) => (renumber.has(+n) ? `[${renumber.get(+n)}]` : '')) : '';
    const record = {
      question, filters, found: verified.found, answer, citations, rejected: verified.rejected.length, passages: passages.length, error: null,
    };
    const id = await this.log.save(record);
    return { ...record, id, translation: null, createdAt: new Date(), message: verified.found ? null : NOT_FOUND_MESSAGE };
  }

  async get(id: string) {
    const q = await this.log.get(id);
    if (!q) throw new NotFoundError(`Consulta ${id} não encontrada`);
    return q;
  }

  recent(limit = 20) {
    return this.log.recent(Math.min(Math.max(limit, 1), 100));
  }

  /** Tradução da resposta para o espanhol; os trechos citados ficam no idioma original. */
  async translate(id: string, target: 'es' | 'pt' = 'es') {
    const q = await this.get(id);
    if (!q.found) return { id, target, text: target === 'es' ? 'Información no encontrada en la base' : NOT_FOUND_MESSAGE };
    if (target === 'es' && q.translation) return { id, target, text: q.translation };
    const text = await this.gateway.translate(q.answer, target, { queryId: id });
    if (target === 'es') await this.log.saveTranslation(id, text);
    return { id, target, text };
  }

  filterOptions() {
    return this.search.filterOptions();
  }
}
