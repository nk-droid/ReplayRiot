import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 53 · The Vault Lock (plans/campaign/stages/stage_053.md). The inner
 * vault door has four locks and a Sundial Beacon splits them.
 * Segment 1, the outer seals: echo 1 hooks iron crate IC from the brace
 * plate and reels (alone it just goes taut); you hook it beside it and
 * reel with it, and IC slides onto seal 1. Seal 1 turns the weigh belt
 * round: crate W rides off post Q2's kerb, over seal 2 and into the chute
 * 3.5 s later. Echo 2 cut the drawbridge's rope on its way (45° from P1's
 * end) and is waiting on Q2's kerb: it hooks W on the plate and ties it.
 * You cross the bridge, hop W and the chute, shoot the key's rope 45° on
 * the way past, take the key and touch the beacon.
 * Segment 2, the vault door: echo 1 climbs to the gallery and hoists
 * portcullis G3 over wheel W3, tied at Q3. Echo 2 walks through, hauls
 * across the slag gap under the flue on ring R3 and runs onto seal 3 as
 * the vault sentinel turns back at the far end of its patrol. You stun it
 * from the mark in the same moment and run past it while it sleeps: echo 2
 * holds seal 3 and you're through the door before it wakes and reaches
 * echo 2. (The doc's way also works: let it eat echo 2 on seal 3 and run
 * while it dozes there. A fed sentinel weighs seal 3; a stunned one never
 * does, so you can't hold it with arrows alone.)
 *
 * Engine pieces (`vault.ts`): `SegmentDef.requires` (the beacon lights only
 * with seals 1 and 2 held by the world, not by echoes, and the key taken;
 * its segment can't end at the exit), `KeyDef.hangFrom` (a key on a rope
 * that arrows cut) and `SwitchDef.enemyWeight: 'fed'` (only a sentinel
 * dozing after a meal weighs seal 3).
 *
 * Changes from the doc:
 * - Segments restart the world (the beacon snapshot isn't built), so the
 *   beacon checks seals 1 and 2 and the key, and the door checks seal 3.
 *   The doc keeps your chain off the tie because a tie carries over; here
 *   the belt does it: 80 px/s (doc 40) with the chute right after seal 2
 *   (x 1328, doc 1500), so W is lost 3.5 s after seal 1 and nobody who
 *   reeled IC gets to Q2 in time (≥ 4.4 s). W is on seal 2 and in reach of
 *   Q2 from 1.5 s to 2.3 s after seal 1.
 * - W is iron (doc: wood). A lone chain could drag a wooden W off the belt
 *   before the reel and tie it back on the plate afterwards: one echo.
 * - An iron stop behind IC (x 420–440) replaces the trench. Reeled over a
 *   pit, IC sags, and with the two reelers' hands a few px apart the
 *   engine's two-chain sum falls just under 2: IC stalled mid-trench and
 *   fell in. On the floor both pulls stay level. The stop keeps pushers
 *   off IC's far face, which was the trench's job.
 * - Seal 1 is x 210–280 (doc 200–280): from the brace's front edge you
 *   pressed it and sent W into the chute early.
 * - Pit B is 300 px (doc 200, a running jump carries ~245) and DB 300 long.
 *   Its rope runs up-west to (620, 40), so the 45° shot comes from P1's end
 *   or IC's floor (doc: pit B's edge, which got echo 2 to Q2 too late).
 * - Q2 stands on a 16 × 20 iron kerb (W rests against it; stand on it to
 *   throw and tie, as in stage 40). The key hangs at y 250 (doc 260, where
 *   a jump's apex came 1 px from reaching it).
 * - The step to the gallery is 80 px wide (doc 40: no landing), the floor
 *   runs under G3 (the doc left a 48 px hole), Q3 is at x 2242 (doc 2238,
 *   beyond tie reach), and the flue block reaches the ceiling (a head step
 *   could climb onto it). The haul starts at x 2526.
 * - The sentinel starts at x 3292 (doc 3150) so it comes back west as echo 2
 *   arrives; the door is wired to seal 3 only.
 * - Seal 3 is held by echo 2 standing on it while you stun the sentinel
 *   (doc: echo 2 is eaten there), so no echo dies before you're out; it
 *   eats echo 2 0.3 s after you're through. Seal 3 counts only a fed
 *   sentinel: a stunned one held it for 2 s, and from beyond the patrol you
 *   could stun it there and walk the 160 px to the door with no echo.
 * - Left out: the gold cage and its fragment, the archer's mark, the slime
 *   trail, the vault door's relief and lock lamps, the hourglass crack.
 */
export const STAGE_053: LevelDef = {
  id: 'the-vault-lock',
  dayLabel: 'Lv 53 • Hourglass Vault',
  title: 'The Vault Lock',
  subtitle: 'Four locks, one checkpoint, two echoes at a time.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  hourglassCrackStage: 2,
  width: 3840,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 22000,
  parMoves: 40,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  segments: [
    {
      id: 'outer-seals',
      title: 'The Outer Seals',
      spawn: spawnOn(60, 420),
      maxClones: 2,
      beacon: { x: 1860, y: 420 },
      requires: { switchIds: ['p-1', 'p-2'], key: true },
    },
    {
      id: 'vault-door',
      title: 'The Vault Door',
      spawn: spawnOn(1846, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ceiling', 25, 0, 3815, 40),
    // Screen 1: the iron seal.
    block('s1-a', 25, 420, 555),
    block('ic-stop', 420, 380, 20, 40),
    block('s1-c', 880, 420, 152),
    block('kerb-q2', 1032, 400, 16, 20),
    block('belt-body', 1048, 420, 280),
    // Chute 1328–1408.
    block('s2-b', 1408, 420, 1112),
    ledge('step-3', 1920, 340, 80),
    block('gallery', 2000, 260, 280, 20),
    block('lintel-3', 2328, 40, 20, 260),
    block('flue', 2440, 40, 340, 320),
    // Slag gap 2520–2660.
    block('s3-c', 2660, 420, 1180),
  ],
  switches: [
    {
      id: 'p-1',
      x: 210,
      y: 420,
      width: 70,
      color: 'amber',
      label: 'Seal 1',
      wirePoints: [
        { x: 245, y: 420 },
        { x: 245, y: 460 },
        { x: 1060, y: 460 },
      ],
    },
    {
      id: 'p-2',
      x: 1196,
      y: 420,
      width: 100,
      color: 'amber',
      label: 'Seal 2',
      wirePoints: [
        { x: 1230, y: 420 },
        { x: 1230, y: 470 },
        { x: 1860, y: 470 },
      ],
    },
    {
      id: 'p-3',
      x: 3100,
      y: 420,
      width: 100,
      color: 'amber',
      label: 'Seal 3',
      enemyWeight: 'fed',
      wirePoints: [
        { x: 3150, y: 420 },
        { x: 3150, y: 460 },
        { x: 3594, y: 460 },
        { x: 3594, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ic', x: 380, y: 380, size: 40, material: 'iron' },
    { id: 'w', x: 1048, y: 380, size: 40, material: 'iron' },
  ],
  sentinels: [
    {
      id: 's',
      x: 3292,
      y: 394,
      minX: 3000,
      maxX: 3300,
      speed: 100,
      radius: 22,
    },
  ],
  key: { id: 'vault-key', x: 1700, y: 250, hangFrom: { x: 1700, y: 40 } },
  drawbridges: [
    {
      id: 'db',
      hingeX: 880,
      y: 420,
      length: 300,
      side: -1,
      anchor: { x: 620, y: 40 },
    },
  ],
  braces: [{ id: 'br', x: 160, y: 420, width: 40 }],
  posts: [
    { id: 'q2', x: 1040, y: 420 },
    { id: 'q3', x: 2242, y: 260 },
  ],
  conveyors: [
    {
      id: 'weigh',
      x: 1048,
      y: 420,
      width: 280,
      speed: 80,
      switchId: 'p-1',
      slip: true,
    },
  ],
  pulleys: [
    {
      id: 'w3',
      x: 2324,
      y: 194,
      load: { kind: 'gate', id: 'g3', ring: { x: 2324, y: 300 } },
    },
  ],
  gates: [
    { id: 'g3', x: 2328, y: 300, width: 20, height: 120, liftedBy: 'w3' },
  ],
  rings: [{ id: 'r3', x: 2712, y: 398, mount: 'wall' }],
  goldFragment: { x: 1540, y: 260, hangFrom: { x: 1540, y: 40 } },
  exit: {
    x: 3560,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-3'],
    requiresKey: false,
  },
  hints: [
    'Iron won’t come to one chain. Reel it from the brace with your echo.',
    'The second seal’s crate rides into the chute fast. Have an echo waiting to tie it.',
    'The beacon needs both seals held by the world, not by echoes, and the key.',
    'The door’s seal counts your echo, or a sentinel dozing after a meal, never a stunned one.',
  ],
};

/** Segment 1: echo 2's way to the kerb at post Q2 (it cuts DB's rope). */
const TO_Q2: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 266 },
  { kind: 'fire', up: true },
  { kind: 'jumpTo', x: 400 },
  { kind: 'runTo', x: 566 },
  { kind: 'waitForDrawbridge', id: 'db' },
  { kind: 'runTo', x: 1012 },
  { kind: 'jumpTo', x: 1034, holdJumpTicks: 4 },
];

/** Segment 2: from the beacon to the slag gap, through G3. */
const TO_FLUE: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 2300 },
  { kind: 'waitForGate', id: 'g3', open: 60 },
  { kind: 'runTo', x: 2526 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 30 },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: 2965 },
];

export const STAGE_053_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Braced reeler on iron crate IC',
          actions: [
            { kind: 'runTo', x: 186 },
            { kind: 'chain', action: 'fire' },
            { kind: 'waitUntil', tick: 210 },
            { kind: 'chain', action: 'reel', ticks: 40 },
          ],
        },
        {
          roleLabel: 'Cuts the drawbridge rope, ties crate W on seal 2',
          actions: [
            ...TO_Q2,
            { kind: 'waitUntil', tick: 360 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 186 },
        { kind: 'chain', action: 'fire' },
        { kind: 'waitUntil', tick: 210 },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 396 },
        { kind: 'jumpTo', x: 480 },
        { kind: 'runTo', x: 1012 },
        { kind: 'jumpTo', x: 1090 },
        { kind: 'runTo', x: 1180 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'jumpTo', x: 1430 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1860, maxTicks: 200 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Hoists portcullis G3 over its wheel and ties it at Q3',
          actions: [
            { kind: 'runTo', x: 1900 },
            { kind: 'jumpTo', x: 1960 },
            { kind: 'jumpTo', x: 2100 },
            { kind: 'runTo', x: 2260 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 14 },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Hauls the flue, holds seal 3 under the vault sentinel',
          actions: [
            ...TO_FLUE,
            { kind: 'waitForSentinel', sentinelId: 's', x: 3270, dir: 1 },
            { kind: 'runTo', x: 3097 },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        ...TO_FLUE,
        // Stun it as echo 2 steps onto seal 3.
        { kind: 'waitForSentinel', sentinelId: 's', x: 3270, dir: 1 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForSentinel', sentinelId: 's', asleep: true },
        { kind: 'runTo', x: 3560, maxTicks: 200 },
      ],
    },
  ],
};
