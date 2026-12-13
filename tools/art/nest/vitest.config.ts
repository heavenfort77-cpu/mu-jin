import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/nest/nest_sample.test.ts'], root: '.', testTimeout: 120000 } });
