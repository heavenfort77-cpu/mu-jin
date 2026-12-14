import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/grille/grille_sample.test.ts'], root: '.', testTimeout: 180000 } });
