import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/audio/clip_report.test.ts'], root: '.', testTimeout: 60000 } });
