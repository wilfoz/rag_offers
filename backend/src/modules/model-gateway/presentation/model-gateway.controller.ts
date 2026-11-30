import { Controller, Get, Inject, Query } from '@nestjs/common';
import { MODEL_CALL_LOG, MODEL_GATEWAY, type ModelCallLog, type ModelGateway } from '../application/ports.js';

@Controller()
export class ModelGatewayController {
  constructor(@Inject(MODEL_GATEWAY) private readonly gateway: ModelGateway, @Inject(MODEL_CALL_LOG) private readonly log: ModelCallLog) {}

  /** Configuração das tarefas, credenciais disponíveis e motivos de recusa. */
  @Get('model-gateway/tasks')
  tasks() {
    return this.gateway.status();
  }

  /** Chamadas registradas, filtráveis pelo contexto (por exemplo ?opportunityId=2 ou ?queryId=…). */
  @Get('model-calls')
  calls(@Query() query: Record<string, string>) {
    const { limit, ...context } = query;
    const ctx = Object.fromEntries(Object.entries(context).map(([k, v]) => [k, /^\d+$/.test(v) ? v : v]));
    return this.log.list({ context: Object.keys(ctx).length ? ctx : undefined, limit: limit ? Number(limit) : undefined });
  }
}
