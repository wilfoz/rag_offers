// Montagem de conferência (add-proposal-assembly, tarefa 5.1): monta PT, PC e histograma de uma oportunidade numa
// pasta nova de conferência, mesmo quando ela já tem proposta entregue, sem registrar revisão na base.
// Uso: npm run assemble-proposal -w backend -- --opportunity <id> [--scope "Lote 02 (AXIA)"]
// Os arquivos vão para OUTPUT_DIR (padrão ./data/saida), em conferencia/<oportunidade>/<data e hora>.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { AssembleProposal } from '../modules/proposal-assembly/application/assemble-proposal.use-case.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const opportunity = arg('opportunity');
  if (!opportunity) throw new Error('Informe --opportunity <id>');
  const scope = arg('scope') ?? '';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
    const folder = ['conferencia', `oportunidade-${opportunity}`, scope ? scope.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') : null, stamp].filter(Boolean).join('/');
    const r = await app.get(AssembleProposal).assemble(opportunity, scope, { folder }, { allowDelivered: true, record: false });
    const filled = r.fields.filter((f) => f.status === 'filled'), pending = r.fields.filter((f) => f.status === 'pending');
    console.log(`Pasta: ${r.folder}`);
    for (const f of r.files) console.log(`  ${f.kind}: ${f.name}`);
    console.log(`Campos: ${filled.length} de ${r.fields.length} com fonte`);
    for (const f of pending) console.log(`  pendente: ${f.label}${f.line ? ` (L${f.line})` : ''}: ${f.reason ?? ''}`);
    for (const l of r.leftovers) console.log(`  restante: ${l}`);
  } finally {
    await app.close();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
