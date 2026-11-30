import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/errors/application-errors.js';
import { TASK_QUEUE, type TaskQueue } from '../../../shared/queue/application/task-queue.port.js';
import { MODEL_GATEWAY, type ModelGateway } from '../../model-gateway/application/ports.js';
import { changedPassages, compareDeliveries, rebuildUnits, sentences, TooManyChangesError, type ChangedPassage } from '../domain/delivery-comparison.js';
import {
  CHANGE_EFFECT_REPOSITORY, RFP_SOURCE_READER, SUGGEST_EFFECTS_TASK, effectsTaskKey,
  type ChangeEffectRepository, type DeliveryDocumentRef, type RfpSourceReader,
} from './ports.js';

const EFFECT_BATCH = 20;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const EFFECTS = z.object({ items: z.array(z.object({ passage: z.number().int(), effect: z.string() })) });

const EFFECT_SYSTEM = `Você ajuda um orçamentista de construção de linhas de transmissão a revisar uma nova revisão de documento do cliente.
Para cada trecho alterado (antes e depois), escreva em uma frase curta, em português, o efeito provável na proposta (prazo, preço, multa, pagamento, garantia, escopo, quantidade, SMS, documentação). Se a alteração for só de forma, diga "Sem efeito na proposta". Não estime valores. É uma sugestão.`;

export interface ChangedDocumentView {
  before: DeliveryDocumentRef; after: DeliveryDocumentRef;
  passages: (ChangedPassage & { effect: string | null })[]; truncated: boolean; note: string | null;
}

/** Remessas de documentos do cliente e a comparação entre duas delas. */
@Injectable()
export class DeliveryComparison {
  constructor(
    @Inject(RFP_SOURCE_READER) private readonly sources: RfpSourceReader,
    @Inject(CHANGE_EFFECT_REPOSITORY) private readonly effects: ChangeEffectRepository,
    @Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  /** Datas de remessa do escopo, com a quantidade de documentos de cada uma. */
  async deliveries(opportunityId: string, scope: string) {
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const docs = await this.sources.deliveryDocuments(opportunityId, scope);
    const counts = new Map<string, number>();
    for (const d of docs) if (d.deliveryDate) counts.set(d.deliveryDate, (counts.get(d.deliveryDate) ?? 0) + 1);
    return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([date, documents]) => ({ date, documents }));
  }

  async compare(opportunityId: string, scope: string, from: string, to: string) {
    if (!DATE.test(from) || !DATE.test(to)) throw new InvalidInputError('Remessas no formato AAAA-MM-DD');
    if (from >= to) throw new InvalidInputError('A remessa de origem deve ser anterior à de destino');
    if (!(await this.sources.opportunity(opportunityId))) throw new NotFoundError(`Oportunidade ${opportunityId} não encontrada`);
    const docs = await this.sources.deliveryDocuments(opportunityId, scope);
    const r = compareDeliveries(docs, from, to) as { added: DeliveryDocumentRef[]; removed: DeliveryDocumentRef[]; changed: { before: DeliveryDocumentRef; after: DeliveryDocumentRef }[] };
    const changed: ChangedDocumentView[] = [];
    for (const c of r.changed) {
      const diff = await this.diff(c.before, c.after);
      const cached = await this.effects.effects(c.before.id, c.after.id);
      changed.push({ ...c, ...diff, passages: diff.passages.map((p) => ({ ...p, effect: cached.get(p.key) ?? null })) });
    }
    return { from, to, added: r.added, removed: r.removed, changed };
  }

  private async diff(before: DeliveryDocumentRef, after: DeliveryDocumentRef) {
    const chunks = await this.sources.chunks([before.id, after.id]);
    const of = (id: string) => sentences(rebuildUnits(chunks.filter((c) => c.documentId === id)));
    const a = of(before.id), b = of(after.id);
    if (!a.length || !b.length) return { passages: [], truncated: false, note: 'sem texto extraído em uma das versões: compare os arquivos diretamente' };
    try {
      const r = changedPassages(a, b);
      const note = r.truncated ? 'mais de 200 trechos alterados: mostrados os primeiros'
        : !r.passages.length ? 'o arquivo é outro, mas o texto extraído é o mesmo (pode haver mudança em tabelas, imagens ou formatação)' : null;
      return { ...r, note };
    } catch (e) {
      if (e instanceof TooManyChangesError) return { passages: [], truncated: true, note: 'documento reescrito (alterações demais para comparar por trechos)' };
      throw e;
    }
  }

  /** Põe na fila a sugestão de efeito dos trechos alterados que ainda não têm. */
  async requestEffects(opportunityId: string, scope: string, from: string, to: string) {
    await this.compare(opportunityId, scope, from, to);
    const { task, created } = await this.queue.enqueue(SUGGEST_EFFECTS_TASK, { opportunityId, scope, from, to }, { key: effectsTaskKey(opportunityId, scope, from, to), maxAttempts: 1 });
    return { taskId: task.id, created };
  }

  async executeEffects(p: { opportunityId: string; scope: string; from: string; to: string }) {
    const r = await this.compare(p.opportunityId, p.scope, p.from, p.to);
    let suggested = 0;
    for (const c of r.changed) {
      const pending = c.passages.filter((x) => !x.effect);
      for (let i = 0; i < pending.length; i += EFFECT_BATCH) {
        const batch = pending.slice(i, i + EFFECT_BATCH);
        const prompt = `Documento: ${c.after.name} (${c.before.revision ?? 'anterior'} → ${c.after.revision ?? 'nova'})\n\n` +
          batch.map((x, j) => `[${j + 1}] ${x.locator}\nAntes: ${x.before || '(não havia)'}\nDepois: ${x.after || '(retirado)'}`).join('\n\n');
        const out = await this.gateway.structured('describe_change_effect', { system: EFFECT_SYSTEM, prompt }, EFFECTS, { opportunityId: p.opportunityId, documentId: c.after.id });
        const effects = out.items.filter((x) => batch[x.passage - 1] && x.effect.trim()).map((x) => ({ key: batch[x.passage - 1].key, effect: x.effect.trim() }));
        await this.effects.save(c.before.id, c.after.id, effects);
        suggested += effects.length;
      }
    }
    return { suggested };
  }
}
