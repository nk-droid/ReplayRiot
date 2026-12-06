import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { gearHound } from '../hounds';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 78 · The Restricted Section (plans/campaign/stages/stage_078.md).
 * Gear hounds (`hounds.ts`): each sees along a forward wedge (240 px,
 * ±20°), growls 0.5 s and charges 300 px/s; wood smashes, iron and stone
 * daze it 1.5 s. It leaps at anyone on a pass above and ahead of it.
 *
 * - Echo 1, the bait: waits on the walkway's left end (outside H1's band),
 *   follows H1 east and overtakes it, is off the walkway's end before the
 *   leap growl ends, hops IC1 and stands on P1 at x 880, one of the door's
 *   two locks. H1 charges, rings off the iron desk and re-charges every
 *   2 s: pinned, facing east, for the rest of the run.
 * - Echo 2, the worker: walks the walkway behind the pinned H1 and drops
 *   onto IC1; behind IC2 it is seen through the barricade, so H2 smashes
 *   WW and dazes on IC2. It hops desk and hound, hooks H2, drags it to T2
 *   and ties it (its charge stops ~70 px short of the perch), crosses the
 *   perch and the high door, drops behind H3 as it heads east, stuns it,
 *   and stalls in FG3 on P3: stone that holds the press plate and stops
 *   H3's charges.
 * - You follow: the walkway behind H1, over IC2 and the dazed H2 right
 *   behind echo 2, the perch and door, then inside H3's stun past it and
 *   over the stone echo to the door.
 * - Secret: from the perch's left end, jump up-left onto the ceiling shelf
 *   for the gold and back while H2 strains on its chain.
 *
 * Changes from the doc:
 * - Plate P1 under the bait (x 840–920) and the door needs P1 and P3: the
 *   bait was only a proof, so one echo cleared the stage (it made echo 1's
 *   overtaking run itself and you stunned H1 and H3). Now echo 1's job
 *   lasts the whole run, at the same time as the stone on P3.
 * - Echo 2, not you, smashes the barricade and ties H2: an echo replays in
 *   a world without you, so it can't follow your aisle-2 work. You follow
 *   it instead (no idle over ~2.5 s).
 * - Hound starts: H1 at x 420 facing west (doc 300 east): at 235 px/s no
 *   echo catches H1 on its first eastward pass (the doc's timing needs
 *   304 px/s). H2 at 1680 and H3 at 2502, both facing east (doc 1800 and
 *   2700 west), so their passes meet echo 2 instead of idling a patrol.
 * - Spawn x 80 (doc 100, which started inside the step).
 * - A sill under the high door (x 1840–1920, y 330–420): without it the
 *   floor ran on under the door and the perch was optional.
 * - P3 is a press plate (only the stalled echo holds it); FG3's node is
 *   shielded. T2 stands on the floor (knot at hand height, y 401).
 * - Hound body and collar are the sentinel's (radius 22, collar 24 px over
 *   its centre; doc 48 × 28 box, collar 10 px over the back).
 * - Left out: the window silhouette, restricted-stack dressing, splinter
 *   art (code-drawn) and the hound's own audio (existing sounds reused).
 */
export const STAGE_078: LevelDef = {
  id: 'the-restricted-section',
  dayLabel: 'Lv 78 • Archives',
  title: 'The Restricted Section',
  subtitle: 'Hounds hit whatever you put in their way.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 26000,
  parMoves: 40,
  // No paradox snags (`corruption` unset): the gear hound is the lesson,
  // and no echo on the route drifts off its recording (the run plays the
  // same with snags on).
  echoVault: true,
  teaches: ['gear-hound'],
  quiver: { stun: 3, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(80, 420),
  platforms: [
    block('rs-wall-l', 0, 0, 25),
    block('rs-floor', 25, 420, 2830),
    block('rs-wall-r', 2855, 0, 25),
    { id: 'rs-step', x: 120, y: 380, width: 20, height: 40, style: 'stone' },
    ledge('rs-walk-1', 140, 330, 540),
    {
      id: 'rs-ceiling-2',
      x: 960,
      y: 260,
      width: 540,
      height: 40,
      style: 'stone',
    },
    ledge('rs-perch-2', 1600, 330, 240),
    {
      id: 'rs-door-lintel',
      x: 1840,
      y: 220,
      width: 80,
      height: 40,
      style: 'stone',
    },
    {
      id: 'rs-door-sill',
      x: 1840,
      y: 330,
      width: 80,
      height: 90,
      style: 'stone',
    },
    ledge('rs-walk-3', 1920, 330, 240),
  ],
  posts: [{ id: 't2', x: 1460, y: 420 }],
  switches: [
    {
      // The reading-room lock: the bait stands on it, in H1's gaze.
      id: 'p1',
      x: 840,
      y: 420,
      width: 80,
      color: 'cyan',
      label: 'P1',
      enemyWeight: 'none',
      // Under the floor all the way to the door.
      wirePoints: [
        { x: 880, y: 420 },
        { x: 880, y: 452 },
        { x: 2830, y: 452 },
        { x: 2830, y: 420 },
      ],
    },
    {
      id: 'p3',
      x: 2420,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P3',
      stoneOnly: true,
      wirePoints: [
        { x: 2460, y: 420 },
        { x: 2460, y: 436 },
        { x: 2814, y: 436 },
        { x: 2814, y: 420 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fg3',
      rect: { x: 2420, y: 300, w: 80, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 2460, y: 300 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ic1', x: 760, y: 380, size: 40, material: 'iron', fixed: true },
    { id: 'ic2', x: 1300, y: 380, size: 40, material: 'iron', fixed: true },
    { id: 'ww1', x: 1400, y: 380, size: 40 },
    { id: 'ww2', x: 1400, y: 340, size: 40 },
  ],
  sentinels: [
    gearHound({ id: 'h1', x: 420, y: 420, minX: 300, maxX: 700 }),
    gearHound({ id: 'h2', x: 1680, y: 420, minX: 1460, maxX: 1800, dir: 1 }),
    gearHound({ id: 'h3', x: 2502, y: 420, minX: 2200, maxX: 2700, dir: 1 }),
  ],
  key: null,
  goldFragment: { x: 1480, y: 236 },
  exit: {
    x: 2780,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p1', 'p3'],
    requiresKey: false,
  },
  hints: [
    'Hounds leap at anyone above and ahead of them. Stay behind their backs.',
    'Wood breaks. Iron and stone stop them cold.',
    'Let an echo stall on the last plate in the grey static: stone holds the plate and stops the hound’s charge.',
  ],
};

export const STAGE_078_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds P1 beyond the iron desk: H1 rings off it for good',
      actions: [
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 260 },
        { kind: 'waitForHound', id: 'h1', x: 402, dir: 1 },
        { kind: 'runTo', x: 720, maxTicks: 200 },
        { kind: 'jumpTo', x: 880 },
        { kind: 'runTo', x: 880 },
      ],
    },
    {
      roleLabel: 'Smashes the barricade, ties H2, and stands as stone on P3',
      actions: [
        { kind: 'waitForHound', id: 'h1', dir: 1 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 230 },
        { kind: 'waitForHound', id: 'h1', x: 600, dir: 1 },
        { kind: 'runTo', x: 790, maxTicks: 300 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'runTo', x: 1270 },
        { kind: 'waitForHound', id: 'h2', mode: 'dazed' },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'runTo', x: 1460 },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1580 },
        { kind: 'jumpTo', x: 1660 },
        { kind: 'runTo', x: 2150, maxTicks: 400 },
        { kind: 'waitForHound', id: 'h3', x: 2300, dir: 1 },
        { kind: 'runTo', x: 2215 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 2460 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForHound', id: 'h1', dir: 1 },
    { kind: 'wait', ticks: 20 },
    { kind: 'jumpTo', x: 150 },
    { kind: 'runTo', x: 200 },
    { kind: 'waitForHound', id: 'h1', mode: 'growl' },
    { kind: 'runTo', x: 790, maxTicks: 300 },
    { kind: 'jumpTo', x: 1000 },
    { kind: 'runTo', x: 1250 },
    { kind: 'waitForHound', id: 'h2', mode: 'dazed' },
    { kind: 'runTo', x: 1284 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: 1580 },
    { kind: 'jumpTo', x: 1660 },
    { kind: 'runTo', x: 2110, maxTicks: 400 },
    { kind: 'waitForHound', id: 'h3', mode: 'asleep' },
    { kind: 'runTo', x: 2400 },
    { kind: 'jumpTo', x: 2540 },
    { kind: 'runTo', x: 2814, maxTicks: 400 },
  ],
};
