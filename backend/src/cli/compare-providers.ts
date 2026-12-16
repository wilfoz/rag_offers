// Comparação entre provedores na tarefa answer_with_sources (add-document-ingestion, tarefa 5.2).
// Uso: npm run compare-providers -w backend -- --questions eval/questions.json --providers anthropic:claude-opus-5-5,gemini:<modelo>
// Cada chamada é cobrada pelo provedor. O resultado vai para OUTPUT_DIR (padrão ./data/saida), num arquivo novo.
import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { PROVIDERS, type ProviderName } from '../modules/model-gateway/domain/model-task.js';
import { parseQuestions } from '../modules/knowledge-search/domain/provider-comparison.js';
import { CompareProviders, type ProviderSpec } from '../modules/knowledge-search/application/compare-providers.use-case.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

export function parseProviders(spec: string | undefined): ProviderSpec[] {
  return (spec ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [provider, ...model] = s.split(':');
    if (!PROVIDERS.includes(provider as ProviderName) || !model.join(':')) throw new Error(`Provedor inválido: "${s}" (use provedor:modelo, com provedor em ${PROVIDERS.join(', ')})`);
    return { provider: provider as ProviderName, model: model.join(':') };
  });
}

/** Caminho que ainda não existe: nunca sobrescreve um resultado anterior. */
export function freshPath(dir: string, base: string, ext: string): string {
  let p = path.join(dir, `${base}${ext}`);
  for (let i = 2; fs.existsSync(p); i++) p = path.join(dir, `${base}-${i}${ext}`);
  return p;
}

async function main() {
  const questionsFile = arg('questions') ?? 'eval/questions.json';
  const providers = parseProviders(arg('providers'));
  if (!providers.length) throw new Error('Informe --providers provedor:modelo[,provedor:modelo]');
  const { questions, errors } = parseQuestions(JSON.parse(fs.readFileSync(questionsFile, 'utf8')));
  if (errors.length) throw new Error(errors.join('; '));
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const runId = `eval-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    const result = await app.get(CompareProviders).execute(questions, providers, runId);
    const dir = app.get<AppConfig>(APP_CONFIG).outputDir;
    fs.mkdirSync(dir, { recursive: true });
    const out = freshPath(dir, `comparacao-provedores-${runId.slice(5, 15)}`, '.json');
    fs.writeFileSync(out, JSON.stringify(result, null, 2), { flag: 'wx' });
    console.table(result.summaries.map((s) => ({
      provedor: s.provider, modelo: s.model, perguntas: s.questions, validadas: s.validated,
      acerto: s.accuracy === null ? 'sem perguntas validadas' : `${Math.round(s.accuracy * 100)}%`,
      citação: `${Math.round(s.citationRate * 100)}%`, erros: s.errors, 'tokens entrada': s.inputTokens, 'tokens saída': s.outputTokens, 'tempo médio (ms)': s.avgDurationMs,
    })));
    console.log(`Resultado completo: ${out}`);
  } finally {
    await app.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; });
}
