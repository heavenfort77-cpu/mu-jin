import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/surge/surge_sample.test.ts'], root: '.', testTimeout: 180000 } });
