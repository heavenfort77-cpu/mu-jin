import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Audio ships as files beside index.html, never inside the page: music (decision 147, 2026-12-12)
// and the narrator clips (decision 153, owner, 2026-12-13: "dont put audio into the game").
// PACK/KEY.mp3 for each key in clips/PACK/index.json, fetched by the game when needed.
// A 7.8 MB page ran the stress scene at about 73% of the 4.1 MB page (run 62).
const FILE_PACKS = ['music', 'narrator'];

function audioFiles(): Plugin {
  return {
    name: 'mujin-audio-files',
    generateBundle() {
      for (const pack of FILE_PACKS) {
        if (!existsSync(`clips/${pack}/index.json`)) continue;
        const keys = JSON.parse(readFileSync(`clips/${pack}/index.json`, 'utf8')) as string[];
        for (const k of keys) this.emitFile({ type: 'asset', fileName: `${pack}/${k}.mp3`, source: readFileSync(`clips/${pack}/${k}.mp3`) });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [audioFiles(), viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100000000, cssCodeSplit: false },
});
