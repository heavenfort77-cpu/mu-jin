import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Audio packs live in the page as non-JS data blocks, not in the JS bundle (batch 23a):
// the script engine never parses them, and a clip's text is read only when it is played.
// Each pack is a folder with index.json (the keys) and KEY.mp3 per key.
// A pack with no folder yet (music before the owner's files are cut) is skipped.
// MUJIN_NO_MUSIC=1 builds the page without the music pack (perf control only, never shipped).
const AUDIO_PACKS = process.env.MUJIN_NO_MUSIC === '1' ? ['narrator'] : ['narrator', 'music'];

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
  };
}

export default defineConfig({
  base: './',
  plugins: [audioBlocks(), viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100000000, cssCodeSplit: false },
});
