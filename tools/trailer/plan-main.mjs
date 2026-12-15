// Footage bank. MODE=doc: field-guide cards on (first sightings). MODE=hk: cards off, plates off.
const MODE = process.env.MODE ?? 'doc';
export default async ({ p, clip, until, run, G }) => {
  const runRight = (jumpEvery = 40, hold = 18) => async (i) => {
    if (i === 0) await p.keyboard.down('d');
    if (i % jumpEvery === 5) await p.keyboard.down(' ');
    if (i % jumpEvery === 5 + hold) await p.keyboard.up(' ');
  };
    await until(() => document.querySelector('canvas.intro.splash') !== null);
  if (MODE === 'doc') { await run(600); await clip('title', 3, 'canvas.intro.splash'); }
  if (MODE === 'hk') await G(() => { const g = window.__game; g.setFlag('doc', 0x7f); g.setFlag('doc2', 0xf); });
  await p.locator('.card.tap').dispatchEvent('pointerdown');
  await until(() => window.__game.state().phase === 'play');
  if (MODE === 'doc') await clip('coldopen', 26);
  else await run(26000);
  await until(() => window.__game.state().phase === 'play');
  const rooms = MODE === 'doc' ? [[6, 'r5'], [9, 'r10'], [10, 'r11'], [4, 'r4'], [1, 'r1']] : [[6, 'r5'], [9, 'r10'], [10, 'r11'], [4, 'r4']];
  for (const [id, name] of rooms) {
    await G((i) => window.__game.enterRoom(i, 260), id);
    await run(1200);
    if (MODE === 'hk') await G(() => window.__game.capTaught());
    await clip('room-' + name, 5, 'canvas.game', runRight());
    await p.keyboard.up('d'); await p.keyboard.up(' ');
  }
  for (const [f, s] of [['warden', 8], ['prism', 8], ['mu4', 10], ['rush', 7]]) {
    await G((k) => window.__game.perfFight(k), f);
    await run(800);
    if (MODE === 'hk') await G(() => window.__game.capTaught());
    await clip('fight-' + f, s, 'canvas.game', MODE === 'hk' ? async (i) => { if (i % 30 === 0) await G(() => window.__game.capTaught()); } : null, MODE === 'hk' ? 60 : 30);
  }
};
