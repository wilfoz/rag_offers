import { Module } from '@nestjs/common';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { OfferControlModule } from '../offer-control/offer-control.module.js';
import { FillProjectFields } from './application/fill-project-fields.use-case.js';
import { PROJECT_FIELD_REPOSITORY, PROJECT_SOURCE_READER } from './application/ports.js';
import { ProjectPageQueries } from './application/project-page.queries.js';
import { PgProjectFieldRepository } from './infrastructure/pg-project-field.repository.js';
import { PgProjectSourceReader } from './infrastructure/pg-project-source.reader.js';
import { ProjectPageController } from './presentation/project-page.controller.js';

@Module({
  imports: [QueueModule, ModelGatewayModule, DocumentsModule, OfferControlModule],
  controllers: [ProjectPageController],
  providers: [
    { provide: PROJECT_SOURCE_READER, useClass: PgProjectSourceReader },
    { provide: PROJECT_FIELD_REPOSITORY, useClass: PgProjectFieldRepository },
    ProjectPageQueries, FillProjectFields,
  ],
  exports: [FillProjectFields, ProjectPageQueries, PROJECT_SOURCE_READER],
})
export class ProjectPageModule {}
