import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/coldopen/coldopen_sample.test.ts'], root: '.', testTimeout: 120000 } });
