import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 76 · Feral Shepherding (plans/campaign/stages/stage_076.md). Two
 * gates on tether plates (`feralTether.ts`): only a restrained beast weighs
 * them, a feral echo tied to a post (or stunned). Tethered, a feral keeps
 * hunting but can't get farther from the post than the chain; it strains
 * at the end, and 3 s after it first strains it wrenches free.
 *
 * - Echo 1 walks left into the crimson alcove and turns feral.
 * - Echo 2 waits at post T1 facing left and, as the feral charges, hooks
 *   it level and ties off at once (~180 px of chain). It walks on; the
 *   feral chases it past the post and strains on PT1, so G1 rises. You and
 *   echo 2 slip through in its 3 s. It tears free, G1 drops behind it and
 *   it presses against G1's back, on PG, for good: the gold cage opens.
 * - Echo 2 waits at the crimson pool's lip, then drops in: feral two.
 * - You push crate C onto PH's outline, stand at post T2 facing left, hook
 *   echo 2's feral as it climbs out of the pool and tie off. Run: it chases
 *   you past T2 and strains on PH beside the crate (two bodies), GX rises,
 *   you hop the crate and run through.
 * - Secret: the cage niche over the pool lip opens while feral 1 stands on
 *   PG; jump in (90 px) for the gold, but feral two hunts you there.
 *
 * Changes from the doc:
 * - PT1 and PH are tether plates. On plain plates the ferals were optional:
 *   echo 1 could just stand on PT1 and echo 2 on PH beside the crate, or a
 *   loose feral could be baited across either plate.
 * - You push the crate, not echo 2. The engine's feral needs 1 s of static
 *   and a 0.75 s tear, so in the doc's order (echo 2 pushes the crate,
 *   walks back to the pool) you idled 4.7 s at T2. Echo 2 now waits 1.5 s
 *   at the pool's lip instead, and you wait at most 2 s anywhere.
 * - A tie keeps the chain's hooked length (the engine never takes up slack
 *   by itself), so the feral strains ~180 px out, not the doc's 140; both
 *   land on the plates.
 * - Posts stand on the floor (knots at hand height; throw from the post's
 *   left so the hook never crosses its knot).
 * - The cage has a wall on its pool side and both are 100 px tall (doc: a
 *   40 px bar, open on the left): from the floor, or from the crate pushed
 *   under it, you could jump in without feral 1 on PG.
 * - Stone lintels over G1 and GX (as the doc's Echo Vault check), walls at
 *   both ends.
 * - Left out: the reading-room desks, the painted crate outline, the
 *   broken-chain window silhouette.
 */
export const STAGE_076: LevelDef = {
  id: 'feral-shepherding',
  dayLabel: 'Lv 76 • Archives',
  title: 'Feral Shepherding',
  subtitle: 'Hook it, tie it, walk away. It holds the plate for three seconds.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 15000,
  parMoves: 28,
  echoVault: true,
  corruption: true,
  teaches: [],
  quiver: { stun: 3, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(200, 420),
  platforms: [
    block('fs-wall-l', 0, 0, 25),
    block('fs-alcove', 25, 500, 120, 40),
    block('fs-floor-1', 145, 420, 955),
    block('fs-g1-lintel', 900, 0, 40, 180),
    {
      id: 'gate-1',
      x: 900,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'pt1',
      behavior: 'retract',
      skin: 'portcullis',
    },
    block('fs-pool', 1100, 500, 160, 40),
    block('fs-floor-2', 1260, 420, 650),
    block('fs-wall-r', 1910, 0, 10),
    block('fs-cage-wall', 1266, 230, 14, 120),
    block('fs-cage-ledge', 1280, 330, 60, 20),
    {
      id: 'cage',
      x: 1340,
      y: 230,
      width: 4,
      height: 100,
      style: 'bridge',
      controlledBySwitchId: 'pg',
      behavior: 'retract',
      skin: 'portcullis',
    },
    block('fs-gx-lintel', 1780, 0, 40, 180),
    {
      id: 'gate-x',
      x: 1780,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'ph',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  posts: [
    { id: 't1', x: 520, y: 420 },
    { id: 't2', x: 1480, y: 420 },
  ],
  switches: [
    {
      id: 'pt1',
      x: 640,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'PT1',
      tetherPlate: true,
      wirePoints: [
        { x: 680, y: 420 },
        { x: 680, y: 450 },
        { x: 920, y: 450 },
        { x: 920, y: 420 },
      ],
    },
    {
      id: 'pg',
      x: 860,
      y: 420,
      width: 40,
      color: 'cyan',
      label: 'PG',
      // Up G1's lintel and along the ceiling to the cage.
      wirePoints: [
        { x: 880, y: 420 },
        { x: 880, y: 30 },
        { x: 1342, y: 30 },
        { x: 1342, y: 230 },
      ],
    },
    {
      id: 'ph',
      x: 1580,
      y: 420,
      width: 160,
      color: 'amber',
      label: 'PH',
      weight: 2,
      tetherPlate: true,
      wirePoints: [
        { x: 1660, y: 420 },
        { x: 1660, y: 450 },
        { x: 1800, y: 450 },
        { x: 1800, y: 420 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fa',
      rect: { x: 25, y: 200, w: 120, h: 300 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 85, y: 500 },
      nodeCoverable: false,
    },
    {
      id: 'fb',
      rect: { x: 1100, y: 200, w: 160, h: 300 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1180, y: 500 },
      nodeCoverable: false,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c', x: 1540, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  goldFragment: { x: 1310, y: 312 },
  exit: {
    x: 1840,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Hook it, tie it, walk away. It strains toward you at the end of the chain.',
    'Three seconds, then it’s free. Be through by then.',
    'At the second gate, push the crate onto its plate first: the tied feral strains beside it, and that’s two bodies.',
  ],
};

/** Echo 2 hooks the charging feral at T1 (it's ~200 px off). */
const T_TIE_1 = 214;
/** Echo 2 drops into the crimson pool. */
const T_POOL = 470;
/** You hook echo 2's feral as it climbs out of the pool. */
const T_TIE_2 = 630;

export const STAGE_076_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Walks into the crimson alcove: the proof feral',
      actions: [{ kind: 'walk', dir: -1, ticks: 40 }],
    },
    {
      roleLabel: 'Tethers the feral on PT1, then turns feral in the pool',
      actions: [
        { kind: 'runTo', x: 505 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: T_TIE_1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 872 },
        { kind: 'waitForSwitch', switchId: 'pt1', maxTicks: 300 },
        { kind: 'runTo', x: 1086 },
        { kind: 'waitUntil', tick: T_POOL },
        { kind: 'runTo', x: 1180 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 60 },
    { kind: 'runTo', x: 800 },
    { kind: 'waitForSwitch', switchId: 'pt1', maxTicks: 400 },
    { kind: 'runTo', x: 1080 },
    { kind: 'jumpTo', x: 1290 },
    { kind: 'runTo', x: 1686 },
    { kind: 'runTo', x: 1466 },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: T_TIE_2 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 1650 },
    { kind: 'jumpTo', x: 1766 },
    { kind: 'waitForSwitch', switchId: 'ph', maxTicks: 200 },
    { kind: 'runTo', x: 1874, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
