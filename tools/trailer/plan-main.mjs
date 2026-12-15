// One pass for both Shorts: field-guide cards and tutorial plates off (capTaught), real speed.
export default async ({ p, clip, until, run, G }) => {
  const runRight = (jumpEvery = 50, hold = 22) => async (i) => {
    if (i === 0) await p.keyboard.down('d');
    if (i % jumpEvery === 8) await p.keyboard.down(' ');
    if (i % jumpEvery === 8 + hold) await p.keyboard.up(' ');
  };
  await until(() => document.querySelector('canvas.intro.splash') !== null);
  await p.locator('.card.tap').dispatchEvent('pointerdown');
  await until(() => window.__game.state().phase === 'play');
  await clip('coldopen', 40);
  await until(() => window.__game.state().phase === 'play');
  for (const [id, name, s] of [[6, 'r5', 6], [9, 'r10', 6], [4, 'r4', 8], [10, 'r11', 12]]) {
    await G((i) => window.__game.enterRoom(i, 260), id);
    await run(300);
    await G(() => window.__game.capTaught());
    await clip('room-' + name, s, 'canvas.game', async (i) => { if (i % 15 === 0) await G(() => window.__game.capTaught()); await runRight()(i); });
    await p.keyboard.up('d'); await p.keyboard.up(' ');
  }
  for (const [f, s] of [['warden', 10], ['prism', 10], ['mu4', 12], ['rush', 9]]) {
    await G((k) => window.__game.perfFight(k), f);
    await run(300);
    await G(() => window.__game.capTaught());
    await clip('fight-' + f, s, 'canvas.game', async (i) => { if (i % 30 === 0) await G(() => window.__game.capTaught()); }, 60);
  }
};
