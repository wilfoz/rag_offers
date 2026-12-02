import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { RunExtraction } from './modules/cost-extraction/application/run-extraction.use-case.js';
import { EXTRACTION_TASK, type ExtractionPayload } from './modules/cost-extraction/application/task-types.js';
import { AnalyzeFile } from './modules/documents/application/analyze-file.use-case.js';
import { Reindex } from './modules/documents/application/reindex.use-case.js';
import { ANALYZE_FILE_TASK, REINDEX_TASK } from './modules/documents/application/task-types.js';
import { DeliveryComparison } from './modules/rfp-analysis/application/delivery-comparison.use-case.js';
import { GenerateRfpAnalysis } from './modules/rfp-analysis/application/generate-rfp-analysis.use-case.js';
import { ANALYZE_RFP_TASK, SUGGEST_EFFECTS_TASK } from './modules/rfp-analysis/application/ports.js';
import { RunInventory } from './modules/inventory/application/run-inventory.use-case.js';
import { FillProjectFields } from './modules/project-page/application/fill-project-fields.use-case.js';
import { FILL_PROJECT_FIELDS_TASK } from './modules/project-page/application/ports.js';
import { OpportunityForms } from './modules/opportunity-forms/application/opportunity-forms.use-case.js';
import { PROPOSE_FORM_RISKS_TASK } from './modules/opportunity-forms/application/ports.js';
import { SupplierQuotes } from './modules/supplier-quotes/application/supplier-quotes.use-case.js';
import { EXTRACT_QUOTE_TASK, NORMALIZE_QUOTES_TASK } from './modules/supplier-quotes/application/ports.js';
import { ClientModels } from './modules/proposal-assembly/application/client-models.use-case.js';
import { SUGGEST_PRICE_MAPPING_TASK } from './modules/proposal-assembly/application/ports.js';
import { INVENTORY_TASK } from './modules/inventory/application/task-types.js';
import { Database } from './shared/database/database.js';
import { migrate } from './shared/database/migrate.js';
import { TaskWorker } from './shared/queue/infrastructure/task-worker.js';
import { WorkerModule } from './worker.module.js';

/** Processo trabalhador: executa as tarefas longas da fila, fora da API. */
async function bootstrap() {
  const ctx = await NestFactory.createApplicationContext(WorkerModule);
  await migrate(ctx.get(Database).pool);
  const worker = ctx.get(TaskWorker);
  const inventory = ctx.get(RunInventory);
  const extraction = ctx.get(RunExtraction);
  worker.register(INVENTORY_TASK, (t) => inventory.execute(String(t.payload.rootFolderId), t.id));
  worker.register(EXTRACTION_TASK, (t) => extraction.execute(t.payload as unknown as ExtractionPayload, t.id));
  const analysis = ctx.get(AnalyzeFile);
  const reindex = ctx.get(Reindex);
  worker.register(ANALYZE_FILE_TASK, (t) => analysis.execute(String(t.payload.fileId)));
  worker.register(REINDEX_TASK, () => reindex.execute());
  const rfp = ctx.get(GenerateRfpAnalysis);
  const comparison = ctx.get(DeliveryComparison);
  worker.register(ANALYZE_RFP_TASK, (t) => rfp.execute(String(t.payload.analysisId)));
  worker.register(SUGGEST_EFFECTS_TASK, (t) => comparison.executeEffects(t.payload as { opportunityId: string; scope: string; from: string; to: string }));
  const fields = ctx.get(FillProjectFields);
  worker.register(FILL_PROJECT_FIELDS_TASK, (t) => fields.execute(String(t.payload.runId)));
  const clientModels = ctx.get(ClientModels);
  worker.register(SUGGEST_PRICE_MAPPING_TASK, (t) => clientModels.executeSuggestions(String(t.payload.modelId)));
  const forms = ctx.get(OpportunityForms);
  worker.register(PROPOSE_FORM_RISKS_TASK, (t) => forms.executeRisks(String(t.payload.runId)));
  const quotes = ctx.get(SupplierQuotes);
  worker.register(EXTRACT_QUOTE_TASK, (t) => quotes.executeExtraction(String(t.payload.quoteId)));
  worker.register(NORMALIZE_QUOTES_TASK, (t) => quotes.executeNormalization(String(t.payload.normalizationId)));
  const stop = () => { void worker.stop().then(() => ctx.close()); };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  await worker.start();
}

void bootstrap();
