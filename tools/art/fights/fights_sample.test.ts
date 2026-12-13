// Batch 109: whole World frames at play size (1.5x) around the fight gates and pickups: R1's
// arena shut with the Lens on the floor and cable B uncut, then cut; the Den shut with the
// Thimble Shield; R4's Warden gate. FIGHTS_TAG names the files. Outside the repo checks:
// npm i --no-save @napi-rs/canvas, then npx vitest run -c tools/art/fights/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('fights sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { World } = await import('../../../src/game/world');
  const S = CONFIG.felt.artScale, V = CONFIG.view;
  const tag = process.env.FIGHTS_TAG ?? 'now';
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const shot = (name: string, room: any, px: number, set: (w: any) => void) => {
    const w = new World() as any;
    w.art = art;
    w.enter(room, px);
    while (!art.bakeStep(room));
    set(w);
    for (let i = 0; i < 40; i++) w.cam.follow?.(w.player.x, w.player.y, room.w, room.h);
    const out = createCanvas(V.width * S, V.height * S);
    const ctx = out.getContext('2d') as any;
    const n = w.draw(ctx, 1, S, false);
    writeFileSync(`fights_${name}_${tag}.png`, out.toBuffer('image/png'));
    console.log(`FIGHTS ${name} (${tag}): ${n} draw calls`);
  };
  const R1 = rooms.R1, R3 = rooms.R3, R4 = rooms.R4;
  shot('r1_arena', R1, R1.arenaX + 200, (w) => { w.arena.fightOn = true; R1.solids[R1.gateSolid * 4] = R1.arenaX; w.arena.lensX = R1.arenaX + 320; });
  shot('r1_cut', R1, R1.cableX - 150, (w) => { w.arena.fightOn = false; R1.solids[R1.gateSolid * 4] = rooms.GATE_OPEN_X; w.arena.cableCut = true; });
  shot('r1_uncut', R1, R1.cableX - 150, (w) => { w.arena.cableCut = false; });
  shot('r3_den', R3, R3.denX + 200, (w) => { w.den.fightOn = true; R3.solids[R3.gateSolid * 4] = R3.denX; w.den.shieldX = R3.denX + 320; });
  // Batch 111: the hub glimpse of Mu through the gap, halfway across.
  shot('hub_glimpse', rooms.HUB, rooms.HUB.w - 400, (w) => { w.glimpseT = Math.round(w.glimpseSteps / 2); });
  shot('r4_warden', R4, R4.wardenX + 200, (w) => { w.warden.fightOn = true; R4.solids[R4.gateSolid * 4] = R4.wardenX; });
});
