import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 70 · Feral (plans/campaign/stages/stage_070.md). Crimson static
 * turns an echo feral: after a 0.75 s tear it hunts the nearest of you,
 * kills you on touch and turns any clean echo it touches feral
 * (`feral.ts`). It jumps as high as you; it can't follow a chain haul.
 *
 * - Echo 1 walks onto PA and stays: lock 1 of the door.
 * - Echo 2 waits a second, then walks through the crimson bath and turns
 *   feral on its far side. You cross first and wait on the floor, nearer
 *   to it than echo 1 is (or it turns back and bites echo 1).
 * - You lead it right, hook R2 at 45° and haul up onto perch 2 (120 px:
 *   out of its jump), then walk along the perch. It follows below onto PB
 *   (lock 2), and PB's weight drops the bars beside it: it is shut in,
 *   pressed against them, holding the plate. You walk on over the
 *   sentinel and drop to the door.
 *
 * Changes from the doc:
 * - No echo dies: the doc's sentinel eats the feral on PB and dozes there
 *   as the plate's weight. Here PB's own bars (`fr-bars`, x 1460–1480,
 *   up while PB is held) trap the feral on the plate instead, and the
 *   sentinel guards the floor between the bars and the door (lane x
 *   1540–1680, doc 1240–1600): the perch is your way past it (or a stun
 *   arrow on it). Perch 2 runs to x 1740 (doc 1560) so you drop off past
 *   the sentinel's lane.
 * - Perches are 120 px up (y 300, doc 130) and the rings sit at y 256
 *   (doc 230): a hook flies level or at 45° only, 200 px at most, so a
 *   floor throw reaches a ring only 144 px up, and a body hangs 43 px
 *   below its ring. 120 px is still out of a feral's jump (106).
 * - The crimson field fills the bath floor to the top of the world (doc
 *   y 200–500): a rider vaulting off echo 1 at the lip flew over the
 *   doc's field and crossed clean, holding PB with no feral at all.
 * - The secret: perch 1 (on R1) over plate PG. A feral waiting under you
 *   holds PG and lifts the cage bar at the perch's end; step into the
 *   niche for the gold. The bar is 120 px tall (y 180–300): a 40 px bar
 *   was hopped from the perch with PG never held.
 * - Left out: the red-eyed window silhouette. The solution doesn't need
 *   perch 1 or R1.
 */
export const STAGE_070: LevelDef = {
  id: 'feral',
  dayLabel: 'Lv 70 • Mirrors',
  title: 'Feral',
  subtitle: 'Your own echo hunts you. Stand where you want it to wait.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 16000,
  parMoves: 24,
  // No paradox snags (`corruption` unset): the bath is the only field (the
  // doc's one labelled corruption at a time), and no echo on the route
  // drifts off its recording.
  echoVault: true,
  teaches: ['strain-feral', 'feral-spread'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('fr-wall-l', 0, 0, 25),
    block('fr-floor-l', 25, 420, 375),
    block('fr-bath', 400, 500, 240),
    block('fr-floor-r', 640, 420, 1255),
    block('fr-wall-r', 1895, 0, 25),
    ledge('fr-perch1', 760, 300, 120),
    ledge('fr-perch2', 1300, 300, 440),
    {
      id: 'fr-bars',
      x: 1460,
      y: 310,
      width: 20,
      height: 110,
      style: 'bridge',
      controlledBySwitchId: 'pb',
      behavior: 'extend',
    },
    {
      id: 'fr-niche-floor',
      x: 880,
      y: 300,
      width: 40,
      height: 20,
      style: 'stone',
    },
    {
      id: 'cage',
      x: 880,
      y: 180,
      width: 8,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'pg',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  rings: [
    { id: 'r1', x: 821, y: 256, mount: 'ceiling' },
    { id: 'r2', x: 1331, y: 256, mount: 'ceiling' },
  ],
  switches: [
    {
      id: 'pa',
      x: 160,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'PA',
      // Up the wall and along the ceiling to the door.
      wirePoints: [
        { x: 200, y: 420 },
        { x: 200, y: 30 },
        { x: 1854, y: 30 },
        { x: 1854, y: 334 },
      ],
    },
    {
      id: 'pb',
      x: 1380,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'PB',
      wirePoints: [
        { x: 1460, y: 420 },
        { x: 1460, y: 436 },
        { x: 1854, y: 436 },
        { x: 1854, y: 420 },
      ],
    },
    {
      id: 'pg',
      x: 800,
      y: 420,
      width: 60,
      color: 'cyan',
      label: 'PG',
      wirePoints: [
        { x: 830, y: 420 },
        { x: 884, y: 420 },
        { x: 884, y: 300 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fp',
      rect: { x: 400, y: 0, w: 240, h: 500 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 520, y: 500 },
      nodeCoverable: false,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      id: 's',
      x: 1540,
      y: 398,
      minX: 1540,
      maxX: 1680,
      speed: 100,
      radius: 22,
    },
  ],
  key: null,
  goldFragment: { x: 900, y: 276 },
  exit: {
    x: 1820,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pa', 'pb'],
    requiresKey: false,
  },
  hints: [
    'A feral hunts whoever is nearest, and it jumps as high as you. Your chain goes higher.',
    'Keep one echo on the first plate. Send the other through the crimson bath, and be nearer the feral than the first echo is.',
    'Stand above the plate. It will wait there for you.',
  ],
};

export const STAGE_070_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds PA',
      actions: [{ kind: 'runTo', x: 200 }],
    },
    {
      roleLabel: 'Crosses the crimson bath and turns feral: the bait',
      actions: [
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 520 },
        { kind: 'jumpTo', x: 700 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 380 },
    { kind: 'jumpTo', x: 520 },
    { kind: 'jumpTo', x: 700 },
    { kind: 'runTo', x: 950 },
    { kind: 'waitForClone', clone: 1, strain: 'feral' },
    { kind: 'wait', ticks: 30 },
    { kind: 'runTo', x: 1200 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 40 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1720, maxTicks: 300 },
    { kind: 'runTo', x: 1854, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
