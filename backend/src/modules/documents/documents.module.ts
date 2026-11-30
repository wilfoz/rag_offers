import { Module } from '@nestjs/common';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { AnalyzeFile } from './application/analyze-file.use-case.js';
import { DocumentQueries } from './application/document-queries.js';
import { IndexChunks } from './application/index-chunks.use-case.js';
import {
  ANALYSIS_FILE_SOURCE, ANALYSIS_LIMITS, ARCHIVE_READER, CHUNK_VECTOR_REPOSITORY, CONTENT_READER, DOCUMENT_READ_MODEL, DOCUMENT_REPOSITORY, TEXT_EXTRACTOR,
} from './application/ports.js';
import { Reindex } from './application/reindex.use-case.js';
import { DEFAULT_LIMITS, type AnalysisLimits } from './domain/analysis-scope.js';
import { FsContentReader } from './infrastructure/fs-content.reader.js';
import { PgAnalysisFileSource } from './infrastructure/pg-analysis-file.source.js';
import { PgChunkVectorRepository } from './infrastructure/pg-chunk-vector.repository.js';
import { PgDocumentReadModel } from './infrastructure/pg-document.read-model.js';
import { PgDocumentRepository } from './infrastructure/pg-document.repository.js';
import { IsolatedTextExtractor } from './infrastructure/isolated-text-extractor.js';
import { YauzlArchiveReader } from './infrastructure/zip-archive.reader.js';
import { DocumentsController } from './presentation/documents.controller.js';

const mb = (v: string | undefined, fallback: number) => (v && Number(v) > 0 ? Number(v) * 1024 * 1024 : fallback);
const int = (v: string | undefined, fallback: number) => (v && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

/** Limites da análise, configuráveis pelo ambiente. */
export function readAnalysisLimits(env: NodeJS.ProcessEnv = process.env): AnalysisLimits {
  return {
    maxBytes: mb(env.DOCUMENT_MAX_MB, DEFAULT_LIMITS.maxBytes),
    zipMaxDepth: int(env.ZIP_MAX_DEPTH, DEFAULT_LIMITS.zipMaxDepth),
    zipMaxFiles: int(env.ZIP_MAX_FILES, DEFAULT_LIMITS.zipMaxFiles),
    zipMaxBytes: mb(env.ZIP_MAX_MB, DEFAULT_LIMITS.zipMaxBytes),
    ocrMaxPages: int(env.OCR_MAX_PAGES, DEFAULT_LIMITS.ocrMaxPages),
    sheetMaxRows: int(env.SHEET_MAX_ROWS, DEFAULT_LIMITS.sheetMaxRows),
    ocrBudgetMs: int(env.OCR_BUDGET_S, DEFAULT_LIMITS.ocrBudgetMs / 1000) * 1000,
    extractionTimeoutMs: int(env.EXTRACTION_TIMEOUT_S, DEFAULT_LIMITS.extractionTimeoutMs / 1000) * 1000,
  };
}

@Module({
  imports: [QueueModule, ModelGatewayModule],
  controllers: [DocumentsController],
  providers: [
    { provide: ANALYSIS_LIMITS, useFactory: () => readAnalysisLimits() },
    { provide: ANALYSIS_FILE_SOURCE, useClass: PgAnalysisFileSource },
    { provide: CONTENT_READER, useClass: FsContentReader },
    { provide: TEXT_EXTRACTOR, useFactory: (l: AnalysisLimits) => new IsolatedTextExtractor({ ocrMaxPages: l.ocrMaxPages, ocrBudgetMs: l.ocrBudgetMs, sheetMaxRows: l.sheetMaxRows, timeoutMs: l.extractionTimeoutMs }), inject: [ANALYSIS_LIMITS] },
    { provide: ARCHIVE_READER, useClass: YauzlArchiveReader },
    { provide: DOCUMENT_REPOSITORY, useClass: PgDocumentRepository },
    { provide: DOCUMENT_READ_MODEL, useClass: PgDocumentReadModel },
    { provide: CHUNK_VECTOR_REPOSITORY, useClass: PgChunkVectorRepository },
    IndexChunks, AnalyzeFile, Reindex, DocumentQueries,
  ],
  exports: [AnalyzeFile, Reindex, IndexChunks],
})
export class DocumentsModule {}
