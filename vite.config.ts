import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Audio packs live in the page as non-JS data blocks, not in the JS bundle (batch 23a):
// the script engine never parses them, and a clip's text is read only when it is played.
// Each pack is a folder with index.json (the keys) and KEY.mp3 per key.
// A pack with no folder yet (music before the owner's files are cut) is skipped.
const AUDIO_PACKS = ['narrator'];
// Packs shipped as files beside index.html (decision 147, 2026-12-12): music/KEY.mp3, fetched
// per room. A 7.8 MB page ran the stress scene at about 73% of the 4.1 MB page (run 62).
const FILE_PACKS = ['music'];

function audioBlocks(): Plugin {
  return {
    name: 'mujin-audio-blocks',
    transformIndexHtml(html) {
      const tags = [];
      for (const pack of AUDIO_PACKS) {
        if (!existsSync(`clips/${pack}/index.json`)) continue;
        const keys = JSON.parse(readFileSync(`clips/${pack}/index.json`, 'utf8')) as string[];
        for (const k of keys) {
          const b64 = readFileSync(`clips/${pack}/${k}.mp3`).toString('base64');
          tags.push({ tag: 'script', attrs: { type: 'application/octet-stream', 'data-audio': `${pack}/${k}` }, children: b64, injectTo: 'body' as const });
        }
      }
      return tags;
    },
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
  plugins: [audioBlocks(), viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100000000, cssCodeSplit: false },
});
