import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { QueueModule } from '../../shared/queue/queue.module.js';
import { ModelGatewayModule } from '../model-gateway/model-gateway.module.js';
import { ProjectPageModule } from '../project-page/project-page.module.js';
import { AssembleProposal } from './application/assemble-proposal.use-case.js';
import { ClientModels } from './application/client-models.use-case.js';
import {
  ASSEMBLY_SOURCE_READER, CLIENT_MODEL_REPOSITORY, CLIENT_WORKBOOK_FILES, COST_FACT_READER, PROPOSAL_DRAFT_REPOSITORY, PROPOSAL_FILE_STORE, TEMPLATE_FILLER,
  TEMPLATE_STORE,
} from './application/ports.js';
import { FsOutputStore } from '../../shared/infrastructure/output/fs-output-store.js';
import { FsTemplateStore, PgAssemblySourceReader, PgProposalDraftRepository } from './infrastructure/pg-assembly.repository.js';
import { DocxTemplateFiller } from './infrastructure/fill-docx.js';
import { FsClientWorkbookFiles, PgClientModelRepository, PgCostFactReader } from './infrastructure/pg-client-model.repository.js';
import { AssemblyController } from './presentation/assembly.controller.js';

@Module({
  imports: [QueueModule, ModelGatewayModule, ProjectPageModule],
  controllers: [AssemblyController],
  providers: [
    { provide: ASSEMBLY_SOURCE_READER, useClass: PgAssemblySourceReader },
    { provide: PROPOSAL_DRAFT_REPOSITORY, useClass: PgProposalDraftRepository },
    { provide: TEMPLATE_STORE, useFactory: (c: AppConfig) => new FsTemplateStore(c.templatesDir), inject: [APP_CONFIG] },
    // Pasta de saída (montada em /data/output no contêiner); a pasta das propostas é somente leitura.
    { provide: PROPOSAL_FILE_STORE, useFactory: (c: AppConfig) => new FsOutputStore(c.outputDir), inject: [APP_CONFIG] },
    { provide: TEMPLATE_FILLER, useClass: DocxTemplateFiller },
    { provide: CLIENT_MODEL_REPOSITORY, useClass: PgClientModelRepository },
    { provide: CLIENT_WORKBOOK_FILES, useClass: FsClientWorkbookFiles },
    { provide: COST_FACT_READER, useClass: PgCostFactReader },
    AssembleProposal, ClientModels,
  ],
  exports: [AssembleProposal, ClientModels],
})
export class ProposalAssemblyModule {}
