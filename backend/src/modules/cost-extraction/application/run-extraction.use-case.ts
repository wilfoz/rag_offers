import { Inject, Injectable } from '@nestjs/common';
import { OpportunityQueries } from '../../inventory/application/opportunity-queries.js';
import { summarizeExtraction } from '../domain/extraction-summary.js';
import {
  EXTRACTION_REPOSITORY, FILE_STAT_READER, WORKBOOK_EXTRACTOR, type ExtractionRepository, type ExtractionVersion, type FileStatReader,
  type WorkbookExtractor,
} from './ports.js';
import type { ExtractionPayload } from './task-types.js';

export interface ExtractionOutcome {
  extractionId: string;
  /** Verdadeiro quando a mesma versão do arquivo e do mapa já estava extraída. */
  reused: boolean;
  lines?: number;
  findings?: number;
}

/** Executor da tarefa: lê a planilha (somente leitura), grava a extração e substitui a carga inicial. */
@Injectable()
export class RunExtraction {
  constructor(
    private readonly opportunities: OpportunityQueries,
    @Inject(EXTRACTION_REPOSITORY) private readonly extractions: ExtractionRepository,
    @Inject(WORKBOOK_EXTRACTOR) private readonly extractor: WorkbookExtractor,
    @Inject(FILE_STAT_READER) private readonly files: FileStatReader,
  ) {}

  async execute(payload: ExtractionPayload, taskId?: string): Promise<ExtractionOutcome> {
    const o = await this.opportunities.get(payload.opportunityId);
    const file = await this.opportunities.locateFile(payload.fileId);
    const before = await this.files.stat(file.absolutePath);
    const version: ExtractionVersion = { fileId: payload.fileId, fileModifiedAt: before.modifiedAt, fileSize: before.size, mapVersion: this.extractor.mapVersion() };
    if (taskId) await this.extractions.failInterrupted(taskId);
    const existing = await this.extractions.findCompleted(version);
    if (existing && !payload.force) return { extractionId: existing, reused: true };

    const id = await this.extractions.start({
      ...version, opportunityId: o.id, folder: o.folder, scope: payload.scope, fileName: file.name, filePath: file.path, fileHash: file.hash, taskId: taskId ?? null,
    });
    try {
      const extraction = this.extractor.extract(file.absolutePath, { client: o.client, code: o.code, category: o.category });
      const after = await this.files.stat(file.absolutePath);
      if (after.modifiedAt.getTime() !== before.modifiedAt.getTime() || after.size !== before.size) {
        throw new Error('O arquivo mudou durante a leitura; extraia de novo.');
      }
      const summary = summarizeExtraction(extraction, !!o.client || o.category === 'auction_study');
      await this.extractions.complete(id, version, { opportunityId: o.id, folder: o.folder, scope: payload.scope }, extraction, summary);
      return { extractionId: id, reused: false, lines: extraction.lines.length, findings: extraction.findings.length };
    } catch (e) {
      await this.extractions.fail(id, (e as Error).message);
      throw e;
    }
  }
}
