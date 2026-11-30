import { Module } from '@nestjs/common';
import { ModelGatewayFactory, ModelGatewayService } from './application/model-gateway.service.js';
import { CHAT_PROVIDERS, EMBEDDING_PROVIDERS, MODEL_CALL_LOG, MODEL_GATEWAY, MODEL_SETTINGS, type ChatProvider, type EmbeddingProvider } from './application/ports.js';
import { AnthropicChatProvider, GeminiChatProvider, GeminiEmbeddingProvider } from './infrastructure/langchain-providers.js';
import { providerKeys, readModelSettings } from './infrastructure/model-settings.js';
import { PgModelCallLog } from './infrastructure/pg-model-call.log.js';
import { ModelGatewayController } from './presentation/model-gateway.controller.js';

@Module({
  controllers: [ModelGatewayController],
  providers: [
    { provide: MODEL_SETTINGS, useFactory: () => readModelSettings() },
    {
      provide: CHAT_PROVIDERS,
      useFactory: (): ChatProvider[] => {
        const keys = providerKeys();
        return [...(keys.anthropic ? [new AnthropicChatProvider(keys.anthropic)] : []), ...(keys.gemini ? [new GeminiChatProvider(keys.gemini)] : [])];
      },
    },
    {
      provide: EMBEDDING_PROVIDERS,
      useFactory: (): EmbeddingProvider[] => { const keys = providerKeys(); return keys.gemini ? [new GeminiEmbeddingProvider(keys.gemini)] : []; },
    },
    { provide: MODEL_CALL_LOG, useClass: PgModelCallLog },
    { provide: MODEL_GATEWAY, useClass: ModelGatewayService },
    ModelGatewayFactory,
  ],
  exports: [MODEL_GATEWAY, MODEL_CALL_LOG, ModelGatewayFactory],
})
export class ModelGatewayModule {}
