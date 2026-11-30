// Linha de execução separada da leitura de um arquivo: o processo principal pode encerrá-la no tempo limite.
import { parentPort, workerData } from 'node:worker_threads';
import { DefaultTextExtractor, type ExtractorLimits } from './text-extractors.js';

interface Job { kind: 'pdf' | 'docx' | 'spreadsheet' | 'route' | 'text'; bytes: Uint8Array; name: string; limits: ExtractorLimits }

const job = workerData as Job;
new DefaultTextExtractor(job.limits).extract(job.kind, job.bytes, job.name).then(
  (content) => parentPort!.postMessage({ ok: true, content }),
  (e: unknown) => parentPort!.postMessage({ ok: false, error: e instanceof Error ? e.message : String(e) }),
);
