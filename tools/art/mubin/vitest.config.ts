import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/mubin/mubin_sample.test.ts'], root: '.', testTimeout: 120000 } });
