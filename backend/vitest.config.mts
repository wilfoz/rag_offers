import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC emite os metadados de decorador que a injeção de dependência do NestJS usa.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { environment: 'node', include: ['test/**/*.test.ts'], fileParallelism: false, testTimeout: 30000 },
});
