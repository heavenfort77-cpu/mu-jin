// Writes claude/Narrator-Script.md from the build (STRINGS, the script, the narration's line
// table and fill pools), so the project doc always matches the game word for word.
// Run: npm run -s narrator-doc > /tmp/Narrator-Script.md
import { STRINGS, type StringKey } from '../src/config';
import { LINES, POOLS } from '../src/game/narration';
import { SCRIPT } from '../src/script/narrator';

const HEADER = `# 無塵 Mu-jin: narrator script (session 18, 2026-12-14)

Generated from the game's STRINGS, src/script/narrator.ts and src/game/narration.ts by scripts/narrator-doc.ts, so it matches the build word for word. Tone: claude/Narrator-Tone.md, with these later decisions superseding it where they differ:

- **Locked** (owner, 2026-12-12, "lock the script"): every event line marked locked, as written in the session-8 draft (the brick-fields line retired, bricks became tape, decision 142; the bench lines are the lint nest's). The 15 astonished proposals are locked with them.
- **Decision 144**: the narrator talks almost continuously. Lines start at most every 6 s; at most one astonished line in four, never two in a row. Fill lines (proposals) play when no event line waits.
- **Decision 148** (owner: "voice line take priority over action"): a started line always plays to its end; Mu waits; pause holds a line. No new line starts during an attack tell in a boss fight (decision 146).
- **Decision 150** (owner: "narrator should make comment to be tutorial on how to attack and float"): the tutorial lines below (proposals), each repeating every 25 s until the move is done, played after first-visit lines and ahead of every other remark.
- **Decision 146** (documentary sequences, field notes with jokes as the sting): the mite, hairball and sunbeam sequences below (proposals); no setup, tension or fill line starts while an attack tell is on screen. Voice: Phonon Edwin, take K (decisions 125-126); new lines are rendered the same way.

Triggers are wired in src/game/narration.ts. Not wired yet: the void tiles (not built). Batch 95 (session 18) added four fill lines to each of R5, R6, R9-R12 (six each now) and sequences for the silverfish, flea, roach and the Prism's own fight (the Prism left the beast sequence); every one is marked (P). Batch 61 (session 14) wired the six locked T2/T3 room lines and added proposals (P) for the Prism, the silverfish, fleas and roaches, the cords, the T2/T3 tutorials, the warm-air skip and Mu's phase 4, and fill pools for R5, R6, R9-R12. Batch 29 wired the locked R8 and missed-jump lines and added proposals (marked P) for the Warden, the cracks and the Rogue gear, three T1 tutorial lines, and the R8 and Pin fill pools.
`;

// Locked lines whose rooms are not built yet: not in STRINGS, kept here until they are.
const WAITING = [
  'hazard.void.first: Swept floor. Nothing grows here. Nothing even slips here gracefully.',
];

// Batch 29 event lines still open for the owner (P).
// Batch 61 (session 14) proposals: the T2/T3 event and tutorial lines beyond the six locked
// room lines.
const PROPOSED = new Set<string>([
  'n.prism.intro', 'n.prism.phase2', 'n.prism.down', 'n.fish.first', 'n.flea.first', 'n.roach.first', 'n.death.bug',
  'n.cord.locked', 'n.cord.one', 'n.cord.all', 'n.tut.dash', 'n.tut.blink', 'n.tut.chain', 'n.robe.first', 'n.tut.flip',
  'n.tut.beam', 'n.ward.first', 'n.skip.duct', 'n.mu.phase4',
  'n.warden.intro', 'n.warden.down', 'n.pin.got', 'n.crack.seen', 'n.crack.first', 'n.step.first', 'n.cloak.first', 'n.flurry.first', 'n.mu.phase3', 'n.mu.clog']);
// Batch 95 (session 18) proposals: four more fill lines per T2/T3 room and the silverfish, flea,
// roach and Prism sequences, marked (P) until the owner locks them.
const NEW95 = (k: string) => /^n\.f\.(r5|r6|r9|r10|r11|r12)\.[3-6]$/.test(k) || /^n\.seq\.(fish|flea|roach|prism)\./.test(k);
const ast = new Set(LINES.filter((l) => l.ast).map((l) => l.key));
const fills = new Set<StringKey>(POOLS.flat());
const out: string[] = [HEADER];
const row = (t: string, k: string, line: string) => `| ${t} | ${k} | ${line} |`;
const narr = SCRIPT.filter((l) => l.speaker === 'narrator' && !fills.has(l.key));
const tut = narr.filter((l) => l.key.startsWith('n.tut.'));
const seqs = narr.filter((l) => l.key.startsWith('n.seq.'));
const events = narr.filter((l) => !l.key.startsWith('n.tut.') && !l.key.startsWith('n.seq.'));

out.push('## Event lines (locked unless P = proposal; A = astonished)\n', '| Trigger | Key | Line |', '|---|---|---|');
for (const l of events) out.push(row(l.trigger, l.key + (ast.has(l.key) ? ' (A)' : '') + (PROPOSED.has(l.key) ? ' (P)' : ''), STRINGS[l.key]));
out.push('', '## Tutorial lines (proposals, decision 150)\n', '| Trigger | Key | Line |', '|---|---|---|');
for (const l of tut) out.push(row(l.trigger, l.key, STRINGS[l.key]));
out.push('', '## Documentary sequences (proposals, decision 146: setup, tension, payoff; three variants each)\n', '| Trigger | Key | Line |', '|---|---|---|');
for (const l of seqs) out.push(row(l.trigger, l.key + (NEW95(l.key) ? ' (P)' : ''), STRINGS[l.key]));
out.push('', "## Fill lines (proposals; one pool per context, the room's pool last)\n", '| Pool | Key | Line |', '|---|---|---|');
for (const pool of POOLS) for (const k of pool) out.push(row(k.split('.')[2]!, k + (NEW95(k) ? ' (P)' : ''), STRINGS[k]));
out.push('', '## Waiting for their rooms (locked, not in the game yet)\n', ...WAITING.map((w) => '- ' + w));
out.push('', '## Mu (browser speech voice, decision 34)\n', '| Trigger | Key | Line |', '|---|---|---|');
for (const l of SCRIPT.filter((x) => x.speaker === 'mu')) out.push(row(l.trigger, l.key, STRINGS[l.key]));
process.stdout.write(out.join('\n') + '\n');
