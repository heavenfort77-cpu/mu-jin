import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/rooms/room_sample.test.ts'], root: '.', testTimeout: 60000 } });
