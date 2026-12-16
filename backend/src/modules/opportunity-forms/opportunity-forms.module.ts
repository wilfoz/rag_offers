import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { FsOutputStore } from '../../shared/infrastructure/output/fs-output-store.js';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { ProjectPageModule } from '../project-page/project-page.module.js';
import { OpportunityForms } from './application/opportunity-forms.use-case.js';
import { FORM_FILLER, FORM_OUTPUT_STORE, FORM_REPOSITORY, FORM_RISK_REPOSITORY, FORM_SOURCE_READER, FORM_TEMPLATE_STORE } from './application/ports.js';
import { DocxFormFiller, FsFormTemplateStore, PgFormRepository, PgFormRiskRepository, PgFormSourceReader } from './infrastructure/pg-forms.repository.js';
import { FormsController } from './presentation/forms.controller.js';

@Module({
  imports: [QueueModule, ModelGatewayModule, ProjectPageModule],
  controllers: [FormsController],
  providers: [
    { provide: FORM_SOURCE_READER, useClass: PgFormSourceReader },
    { provide: FORM_RISK_REPOSITORY, useClass: PgFormRiskRepository },
    { provide: FORM_REPOSITORY, useClass: PgFormRepository },
    { provide: FORM_TEMPLATE_STORE, useFactory: (c: AppConfig) => new FsFormTemplateStore(c.templatesDir), inject: [APP_CONFIG] },
    { provide: FORM_FILLER, useClass: DocxFormFiller },
    // Pasta de saída (montada em /data/output no contêiner); a pasta das propostas é somente leitura.
    { provide: FORM_OUTPUT_STORE, useFactory: (c: AppConfig) => new FsOutputStore(c.outputDir), inject: [APP_CONFIG] },
    OpportunityForms,
  ],
  exports: [OpportunityForms],
})
export class OpportunityFormsModule {}
