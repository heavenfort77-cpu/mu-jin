import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/fights/fights_sample.test.ts'], root: '.', testTimeout: 180000 } });
