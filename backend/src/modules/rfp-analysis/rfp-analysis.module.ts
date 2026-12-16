import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { DeliveryComparison } from './application/delivery-comparison.use-case.js';
import { GenerateRfpAnalysis } from './application/generate-rfp-analysis.use-case.js';
import { CHANGE_EFFECT_REPOSITORY, OUTPUT_WRITER, RFP_ANALYSIS_REPOSITORY, RFP_SOURCE_READER, WORKBOOK_FACTS_READER } from './application/ports.js';
import { RfpAnalysisQueries } from './application/rfp-analysis-queries.js';
import { FsOutputWriter, PgChangeEffectRepository, PgRfpAnalysisRepository } from './infrastructure/pg-rfp-analysis.repository.js';
import { PgRfpSourceReader, PgWorkbookFactsReader } from './infrastructure/pg-rfp-source.reader.js';
import { RfpAnalysisController } from './presentation/rfp-analysis.controller.js';

@Module({
  imports: [QueueModule, ModelGatewayModule],
  controllers: [RfpAnalysisController],
  providers: [
    { provide: RFP_SOURCE_READER, useClass: PgRfpSourceReader },
    { provide: WORKBOOK_FACTS_READER, useClass: PgWorkbookFactsReader },
    { provide: RFP_ANALYSIS_REPOSITORY, useClass: PgRfpAnalysisRepository },
    { provide: CHANGE_EFFECT_REPOSITORY, useClass: PgChangeEffectRepository },
    // Pasta de destino dos arquivos gerados (montada em /data/output no contêiner).
    { provide: OUTPUT_WRITER, useFactory: (c: AppConfig) => new FsOutputWriter(c.outputDir), inject: [APP_CONFIG] },
    GenerateRfpAnalysis, RfpAnalysisQueries, DeliveryComparison,
  ],
  exports: [GenerateRfpAnalysis, DeliveryComparison],
})
export class RfpAnalysisModule {}
